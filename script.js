(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const TARGET_DISTANCE = 4500; // meters to finish line

  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
  };

  let gameState = "title"; // "title" | "playing" | "gameover" | "victory"
  let lastTimestamp = 0;
  let elapsedTime = 0;
  let bestTime = null;
  let screenShake = 0;

  const car = {
    x: LOGICAL_WIDTH / 2,
    y: LOGICAL_HEIGHT - 120,
    vx: 0,
    speed: 0,
    maxSpeed: 540,
    boostSpeed: 760,
    accel: 420,
    brakeDecel: 520,
    drag: 160,
    steerSpeed: 420,
    width: 38,
    height: 64,
    angle: 0,
    nitro: 100,
    health: 100,
    invulnTimer: 0,
    distance: 0,
  };

  let roadOffset = 0;
  let roadCurve = 0;
  let roadCurveTarget = 0;
  let curveTimer = 0;

  const obstacles = [];
  const pickups = [];
  const particles = [];
  const scenery = [];
  const tireMarks = [];
  const dunes = [];

  function initScenery() {
    scenery.length = 0;
    dunes.length = 0;

    for (let i = 0; i < 8; i++) {
      dunes.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        rx: 90 + Math.random() * 110,
        ry: 36 + Math.random() * 44,
        rot: (Math.random() - 0.5) * 0.45,
      });
    }

    for (let i = 0; i < 48; i++) {
      const roll = Math.random();
      let type = "stone";
      if (roll < 0.36) type = "cactus";
      else if (roll < 0.52) type = "mountain";
      else if (roll < 0.72) type = "duneRock";

      const isLeft = Math.random() < 0.5;
      const edgeBand = type === "mountain" ? 130 : 230;
      const x = isLeft
        ? Math.random() * edgeBand
        : LOGICAL_WIDTH - Math.random() * edgeBand;

      scenery.push({
        x,
        y: Math.random() * LOGICAL_HEIGHT,
        size: type === "mountain" ? 34 + Math.random() * 28 : 10 + Math.random() * 20,
        type,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  function resetGame() {
    car.x = LOGICAL_WIDTH / 2;
    car.y = LOGICAL_HEIGHT - 120;
    car.vx = 0;
    car.speed = 0;
    car.angle = 0;
    car.nitro = 100;
    car.health = 100;
    car.invulnTimer = 0;
    car.distance = 0;

    elapsedTime = 0;
    screenShake = 0;
    roadOffset = 0;
    roadCurve = 0;
    roadCurveTarget = 0;
    curveTimer = 2.5;

    obstacles.length = 0;
    pickups.length = 0;
    particles.length = 0;
    tireMarks.length = 0;
    initScenery();
  }

  function getRoadBounds(y) {
    const roadWidth = 420;
    const progress = (LOGICAL_HEIGHT - y) / LOGICAL_HEIGHT;
    const curveOffset = Math.sin(progress * Math.PI * 0.8) * roadCurve * 120;
    const center = LOGICAL_WIDTH / 2 + curveOffset;
    return {
      left: center - roadWidth / 2,
      right: center + roadWidth / 2,
      center,
      width: roadWidth,
    };
  }

  function spawnObstacle() {
    const bounds = getRoadBounds(-40);
    const margin = 40;
    const x = bounds.left + margin + Math.random() * (bounds.width - margin * 2);
    const type = Math.random() < 0.65 ? "rock" : "barrel";
    obstacles.push({
      x,
      y: -50,
      radius: type === "rock" ? 20 + Math.random() * 10 : 16,
      type,
      hit: false,
    });
  }

  function spawnPickup() {
    const bounds = getRoadBounds(-40);
    const margin = 48;
    const x = bounds.left + margin + Math.random() * (bounds.width - margin * 2);
    const type = Math.random() < 0.7 ? "nitro" : "repair";
    pickups.push({
      x,
      y: -40,
      radius: 15,
      type,
      pulse: Math.random() * Math.PI * 2,
    });
  }

  function spawnDust(x, y, count = 2, color = "rgba(235, 195, 130, 0.55)") {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 50,
        vy: 60 + Math.random() * 90,
        size: 5 + Math.random() * 8,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        color,
      });
    }
  }

  let obstacleSpawnTimer = 0.9;
  let pickupSpawnTimer = 2.4;

  function update(dt) {
    if (gameState !== "playing") return;

    elapsedTime += dt;
    if (car.invulnTimer > 0) car.invulnTimer = Math.max(0, car.invulnTimer - dt);
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);

    // Road curve variation
    curveTimer -= dt;
    if (curveTimer <= 0) {
      roadCurveTarget = (Math.random() - 0.5) * 1.6;
      curveTimer = 3 + Math.random() * 3;
    }
    roadCurve += (roadCurveTarget - roadCurve) * Math.min(1, dt * 1.2);

    // Acceleration & Nitro
    const boosting = keys.boost && car.nitro > 0 && car.speed > 80;
    const currentMax = boosting ? car.boostSpeed : car.maxSpeed;

    if (boosting) {
      car.nitro = Math.max(0, car.nitro - 36 * dt);
      car.speed = Math.min(currentMax, car.speed + car.accel * 1.6 * dt);
      spawnDust(car.x - 10, car.y + 30, 1, "rgba(255, 140, 66, 0.75)");
      spawnDust(car.x + 10, car.y + 30, 1, "rgba(255, 210, 90, 0.75)");
    } else {
      car.nitro = Math.min(100, car.nitro + 8 * dt);
      if (keys.up) {
        car.speed = Math.min(currentMax, car.speed + car.accel * dt);
      } else if (keys.down) {
        car.speed = Math.max(0, car.speed - car.brakeDecel * dt);
      } else {
        car.speed = Math.max(0, car.speed - car.drag * dt);
      }
    }

    // Steering
    let steerInput = 0;
    if (keys.left) steerInput -= 1;
    if (keys.right) steerInput += 1;

    const steerFactor = Math.min(1, car.speed / 180);
    car.vx += (steerInput * car.steerSpeed * steerFactor - car.vx) * Math.min(1, dt * 10);
    car.x += car.vx * dt;
    car.angle = (car.vx / car.steerSpeed) * 0.24;

    // Off-road sand drag
    const bounds = getRoadBounds(car.y);
    const offRoad = car.x < bounds.left + 16 || car.x > bounds.right - 16;
    if (offRoad) {
      car.speed = Math.max(120, car.speed - 260 * dt);
      if (Math.random() < 0.65) {
        spawnDust(car.x, car.y + 26, 2, "rgba(218, 165, 95, 0.65)");
      }
    } else if (car.speed > 120 && Math.random() < 0.45) {
      spawnDust(car.x - 12, car.y + 28, 1);
      spawnDust(car.x + 12, car.y + 28, 1);
    }

    car.x = Math.max(36, Math.min(LOGICAL_WIDTH - 36, car.x));

    // Advance world
    const worldMove = car.speed * dt;
    roadOffset = (roadOffset + worldMove) % 80;
    car.distance += worldMove * 0.04;

    // Leave tire marks from rear wheels
    if (car.speed > 90) {
      const cosA = Math.cos(car.angle);
      const sinA = Math.sin(car.angle);
      const rearY = 20;
      const trackHalf = 13;
      tireMarks.push(
        {
          x: car.x - trackHalf * cosA - rearY * sinA,
          y: car.y - trackHalf * sinA + rearY * cosA,
          angle: car.angle,
          alpha: offRoad ? 0.34 : 0.24,
        },
        {
          x: car.x + trackHalf * cosA - rearY * sinA,
          y: car.y + trackHalf * sinA + rearY * cosA,
          angle: car.angle,
          alpha: offRoad ? 0.34 : 0.24,
        }
      );
      if (tireMarks.length > 260) {
        tireMarks.splice(0, tireMarks.length - 260);
      }
    }

    for (let i = tireMarks.length - 1; i >= 0; i--) {
      tireMarks[i].y += worldMove;
      tireMarks[i].alpha -= dt * 0.14;
      if (tireMarks[i].alpha <= 0 || tireMarks[i].y > LOGICAL_HEIGHT + 30) {
        tireMarks.splice(i, 1);
      }
    }

    for (const d of dunes) {
      d.y += worldMove * 0.72;
      if (d.y > LOGICAL_HEIGHT + 90) {
        d.y = -90;
        d.x = Math.random() * LOGICAL_WIDTH;
      }
    }

    if (car.distance >= TARGET_DISTANCE) {
      gameState = "victory";
      if (bestTime === null || elapsedTime < bestTime) {
        bestTime = elapsedTime;
      }
      return;
    }

    // Scenery scroll
    for (const item of scenery) {
      item.y += worldMove * 0.85;
      if (item.y > LOGICAL_HEIGHT + 40) {
        item.y = -40;
        const topBounds = getRoadBounds(0);
        if (Math.random() < 0.5) {
          item.x = Math.random() * Math.max(40, topBounds.left - 35);
        } else {
          item.x = topBounds.right + 35 + Math.random() * Math.max(40, LOGICAL_WIDTH - topBounds.right - 35);
        }
      }
    }

    // Spawn obstacles & pickups
    obstacleSpawnTimer -= dt * (0.6 + car.speed / 500);
    if (obstacleSpawnTimer <= 0) {
      spawnObstacle();
      obstacleSpawnTimer = 0.65 + Math.random() * 0.85;
    }

    pickupSpawnTimer -= dt;
    if (pickupSpawnTimer <= 0) {
      spawnPickup();
      pickupSpawnTimer = 2.6 + Math.random() * 2.2;
    }

    // Update obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.y += worldMove;

      if (!obs.hit && car.invulnTimer <= 0) {
        const dx = car.x - obs.x;
        const dy = car.y - obs.y;
        const hitDist = obs.radius + 18;
        if (dx * dx + dy * dy < hitDist * hitDist) {
          obs.hit = true;
          car.health = Math.max(0, car.health - 25);
          car.speed *= 0.45;
          car.invulnTimer = 1.1;
          screenShake = 12;
          spawnDust(obs.x, obs.y, 12, "rgba(255, 110, 64, 0.8)");
          if (car.health <= 0) {
            gameState = "gameover";
          }
        }
      }

      if (obs.y > LOGICAL_HEIGHT + 60) {
        obstacles.splice(i, 1);
      }
    }

    // Update pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.y += worldMove;
      p.pulse += dt * 5;

      const dx = car.x - p.x;
      const dy = car.y - p.y;
      if (dx * dx + dy * dy < (p.radius + 22) * (p.radius + 22)) {
        if (p.type === "nitro") {
          car.nitro = Math.min(100, car.nitro + 38);
          spawnDust(p.x, p.y, 8, "rgba(72, 202, 228, 0.85)");
        } else {
          car.health = Math.min(100, car.health + 25);
          spawnDust(p.x, p.y, 8, "rgba(128, 237, 153, 0.85)");
        }
        pickups.splice(i, 1);
        continue;
      }

      if (p.y > LOGICAL_HEIGHT + 50) {
        pickups.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function drawRoad() {
    // Golden desert sand base
    const sandGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sandGrad.addColorStop(0, "#f2c572");
    sandGrad.addColorStop(0.5, "#e6ad56");
    sandGrad.addColorStop(1, "#d49141");
    ctx.fillStyle = sandGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Sand dunes with sunlit crests and soft shadows
    for (const d of dunes) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);

      // Dune shadow side (bottom-right)
      ctx.fillStyle = "rgba(168, 102, 38, 0.22)";
      ctx.beginPath();
      ctx.ellipse(10, 10, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit dune crest
      const crestGrad = ctx.createLinearGradient(-d.rx, -d.ry, d.rx, d.ry);
      crestGrad.addColorStop(0, "rgba(255, 224, 150, 0.42)");
      crestGrad.addColorStop(1, "rgba(220, 155, 75, 0.12)");
      ctx.fillStyle = crestGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle wind-swept sand ripples
    ctx.strokeStyle = "rgba(175, 110, 42, 0.15)";
    ctx.lineWidth = 2;
    for (let y = (roadOffset % 80) - 80; y < LOGICAL_HEIGHT; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(LOGICAL_WIDTH * 0.33, y + 10, LOGICAL_WIDTH * 0.66, y - 6, LOGICAL_WIDTH, y + 14);
      ctx.stroke();
    }

    // Roadway strip
    const segments = 24;
    const segH = LOGICAL_HEIGHT / segments;
    for (let i = 0; i < segments; i++) {
      const y1 = i * segH;
      const y2 = y1 + segH + 1;
      const b1 = getRoadBounds(y1);
      const b2 = getRoadBounds(y2);

      // Compacted desert dirt track
      ctx.fillStyle = "#9b6438";
      ctx.beginPath();
      ctx.moveTo(b1.left, y1);
      ctx.lineTo(b1.right, y1);
      ctx.lineTo(b2.right, y2);
      ctx.lineTo(b2.left, y2);
      ctx.closePath();
      ctx.fill();

      // Track borders
      ctx.strokeStyle = "#f7dda4";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b1.left, y1);
      ctx.lineTo(b2.left, y2);
      ctx.moveTo(b1.right, y1);
      ctx.lineTo(b2.right, y2);
      ctx.stroke();
    }

    // Center dashed line
    ctx.strokeStyle = "rgba(255, 243, 214, 0.55)";
    ctx.lineWidth = 4;
    for (let y = (roadOffset % 80) - 80; y < LOGICAL_HEIGHT; y += 80) {
      const b1 = getRoadBounds(y);
      const b2 = getRoadBounds(y + 38);
      ctx.beginPath();
      ctx.moveTo(b1.center, y);
      ctx.lineTo(b2.center, y + 38);
      ctx.stroke();
    }

    // Tire marks
    for (const tm of tireMarks) {
      ctx.save();
      ctx.translate(tm.x, tm.y);
      ctx.rotate(tm.angle);
      ctx.fillStyle = `rgba(68, 42, 22, ${tm.alpha.toFixed(3)})`;
      ctx.fillRect(-3, -6, 6, 12);
      ctx.restore();
    }
  }

  function drawScenery() {
    for (const item of scenery) {
      ctx.save();
      ctx.translate(item.x, item.y);

      if (item.type === "mountain") {
        // Directional shadow
        ctx.fillStyle = "rgba(62, 34, 16, 0.28)";
        ctx.beginPath();
        ctx.ellipse(14, 14, item.size * 1.05, item.size * 0.72, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Outer rocky base
        ctx.fillStyle = "#8f5334";
        ctx.beginPath();
        ctx.moveTo(-item.size, item.size * 0.35);
        ctx.lineTo(-item.size * 0.55, -item.size * 0.65);
        ctx.lineTo(item.size * 0.25, -item.size * 0.75);
        ctx.lineTo(item.size, item.size * 0.2);
        ctx.lineTo(item.size * 0.45, item.size * 0.72);
        ctx.lineTo(-item.size * 0.6, item.size * 0.68);
        ctx.closePath();
        ctx.fill();

        // Sunlit mesa top
        ctx.fillStyle = "#b56e45";
        ctx.beginPath();
        ctx.moveTo(-item.size * 0.45, item.size * 0.12);
        ctx.lineTo(-item.size * 0.25, -item.size * 0.4);
        ctx.lineTo(item.size * 0.22, -item.size * 0.42);
        ctx.lineTo(item.size * 0.46, item.size * 0.08);
        ctx.lineTo(0, item.size * 0.3);
        ctx.closePath();
        ctx.fill();
      } else if (item.type === "cactus") {
        // Directional shadow
        ctx.fillStyle = "rgba(62, 34, 16, 0.28)";
        ctx.beginPath();
        ctx.ellipse(8, 8, 12, 6, 0.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#3f7a38";
        ctx.fillRect(-4, -item.size * 0.6, 8, item.size * 1.2);
        ctx.fillRect(-12, -item.size * 0.25, 8, 5);
        ctx.fillRect(-12, -item.size * 0.45, 5, item.size * 0.25);
        ctx.fillRect(4, -item.size * 0.1, 8, 5);
        ctx.fillRect(7, -item.size * 0.35, 5, item.size * 0.3);

        // Sunlit highlight
        ctx.fillStyle = "#5fa352";
        ctx.fillRect(-3, -item.size * 0.55, 3, item.size * 1.05);
      } else if (item.type === "stone") {
        ctx.rotate(item.rot);
        ctx.fillStyle = "rgba(62, 34, 16, 0.24)";
        ctx.beginPath();
        ctx.ellipse(4, 4, item.size * 0.48, item.size * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#7d5940";
        ctx.beginPath();
        ctx.ellipse(0, 0, item.size * 0.45, item.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dune rock with shadow
        ctx.fillStyle = "rgba(62, 34, 16, 0.26)";
        ctx.beginPath();
        ctx.ellipse(6, 6, item.size * 0.72, item.size * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#9e6236";
        ctx.beginPath();
        ctx.ellipse(0, 0, item.size * 0.7, item.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#be7d4b";
        ctx.beginPath();
        ctx.ellipse(-item.size * 0.15, -item.size * 0.1, item.size * 0.35, item.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawObstaclesAndPickups() {
    for (const obs of obstacles) {
      ctx.save();
      ctx.translate(obs.x, obs.y);
      if (obs.type === "rock") {
        ctx.fillStyle = "#6c4a35";
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#8a6248";
        ctx.beginPath();
        ctx.arc(-obs.radius * 0.25, -obs.radius * 0.25, obs.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#d62828";
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fcbf49";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of pickups) {
      const scale = 1 + Math.sin(p.pulse) * 0.12;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      ctx.fillStyle = p.type === "nitro" ? "#00b4d8" : "#52b788";
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.type === "nitro" ? "N" : "+", 0, 1);
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const pt of particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCar() {
    if (car.invulnTimer > 0 && Math.floor(car.invulnTimer * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.fillRect(-car.width / 2 + 4, -car.height / 2 + 6, car.width, car.height);

    // Wheels
    ctx.fillStyle = "#1f1f1f";
    ctx.fillRect(-car.width / 2 - 4, -car.height / 2 + 8, 6, 14);
    ctx.fillRect(car.width / 2 - 2, -car.height / 2 + 8, 6, 14);
    ctx.fillRect(-car.width / 2 - 4, car.height / 2 - 22, 6, 14);
    ctx.fillRect(car.width / 2 - 2, car.height / 2 - 22, 6, 14);

    // Body
    ctx.fillStyle = "#e76f51";
    ctx.beginPath();
    ctx.roundRect(-car.width / 2, -car.height / 2, car.width, car.height, 8);
    ctx.fill();

    // Rally stripe
    ctx.fillStyle = "#fff3d6";
    ctx.fillRect(-4, -car.height / 2, 8, car.height);

    // Windshield
    ctx.fillStyle = "#264653";
    ctx.beginPath();
    ctx.roundRect(-car.width / 2 + 5, -car.height / 2 + 12, car.width - 10, 16, 4);
    ctx.fill();

    // Headlights
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(-car.width / 2 + 4, -car.height / 2, 7, 4);
    ctx.fillRect(car.width / 2 - 11, -car.height / 2, 7, 4);

    ctx.restore();
  }

  function drawHUD() {
    ctx.save();
    ctx.fillStyle = "rgba(26, 17, 11, 0.72)";
    ctx.beginPath();
    ctx.roundRect(18, 16, 250, 86, 10);
    ctx.fill();

    ctx.fillStyle = "#fff6ea";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(`SPEED: ${Math.round(car.speed * 0.35)} km/h`, 32, 42);
    ctx.fillText(`DIST: ${Math.min(TARGET_DISTANCE, Math.round(car.distance))} / ${TARGET_DISTANCE} m`, 32, 66);
    ctx.fillText(`TIME: ${elapsedTime.toFixed(1)}s`, 32, 90);

    // Health & Nitro bars
    ctx.fillStyle = "rgba(26, 17, 11, 0.72)";
    ctx.beginPath();
    ctx.roundRect(LOGICAL_WIDTH - 248, 16, 230, 74, 10);
    ctx.fill();

    ctx.fillStyle = "#fff6ea";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("ARMOR", LOGICAL_WIDTH - 232, 37);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(LOGICAL_WIDTH - 165, 26, 130, 12);
    ctx.fillStyle = car.health > 35 ? "#52b788" : "#e63946";
    ctx.fillRect(LOGICAL_WIDTH - 165, 26, (130 * car.health) / 100, 12);

    ctx.fillStyle = "#fff6ea";
    ctx.fillText("NITRO", LOGICAL_WIDTH - 232, 68);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(LOGICAL_WIDTH - 165, 57, 130, 12);
    ctx.fillStyle = "#00b4d8";
    ctx.fillRect(LOGICAL_WIDTH - 165, 57, (130 * car.nitro) / 100, 12);

    ctx.restore();
  }

  function drawOverlay(title, subtitle, prompt) {
    ctx.save();
    ctx.fillStyle = "rgba(20, 12, 7, 0.68)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f4a261";
    ctx.font = "bold 52px sans-serif";
    ctx.fillText(title, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 60);

    ctx.fillStyle = "#fff6ea";
    ctx.font = "20px sans-serif";
    ctx.fillText(subtitle, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 10);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(prompt, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 55);

    ctx.fillStyle = "rgba(255, 246, 234, 0.75)";
    ctx.font = "15px sans-serif";
    ctx.fillText("Controls: W/A/S/D or Arrow Keys to Drive • Space for Nitro", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 110);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (screenShake > 0) {
      const sx = (Math.random() - 0.5) * screenShake;
      const sy = (Math.random() - 0.5) * screenShake;
      ctx.translate(sx, sy);
    }

    drawRoad();
    drawScenery();
    drawParticles();
    drawObstaclesAndPickups();
    drawCar();
    ctx.restore();

    if (gameState === "playing") {
      drawHUD();
    } else if (gameState === "title") {
      drawOverlay(
        "DESERT RALLY (G0062)",
        "Race 4,500m across the canyon dunes. Dodge rocks & grab nitro!",
        "Press ENTER or SPACE (or Tap) to Start"
      );
    } else if (gameState === "gameover") {
      drawOverlay(
        "WRECKED IN THE DUNES",
        `Distance reached: ${Math.round(car.distance)}m in ${elapsedTime.toFixed(1)}s`,
        "Press ENTER or SPACE (or Tap) to Retry"
      );
    } else if (gameState === "victory") {
      drawOverlay(
        "RALLY COMPLETE!",
        `Finish Time: ${elapsedTime.toFixed(2)}s  |  Best: ${bestTime.toFixed(2)}s`,
        "Press ENTER or SPACE (or Tap) to Race Again"
      );
    }
  }

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  function handleKey(e, isDown) {
    switch (e.code) {
      case "ArrowUp":
      case "KeyW":
        keys.up = isDown;
        break;
      case "ArrowDown":
      case "KeyS":
        keys.down = isDown;
        break;
      case "ArrowLeft":
      case "KeyA":
        keys.left = isDown;
        break;
      case "ArrowRight":
      case "KeyD":
        keys.right = isDown;
        break;
      case "Space":
        keys.boost = isDown;
        if (isDown && gameState !== "playing") {
          resetGame();
          gameState = "playing";
        }
        break;
      case "Enter":
        if (isDown && gameState !== "playing") {
          resetGame();
          gameState = "playing";
        }
        break;
    }
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    handleKey(e, true);
  });

  window.addEventListener("keyup", (e) => handleKey(e, false));

  canvas.addEventListener("pointerdown", () => {
    if (gameState !== "playing") {
      resetGame();
      gameState = "playing";
    }
  });

  initScenery();
  requestAnimationFrame(gameLoop);
})();
