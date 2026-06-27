const modeData = {
  walk: { name: "步行", speed: 4.5, cost: 0, co2: 0, comfort: 62 },
  bike: { name: "骑行", speed: 13, cost: 1.5, co2: 0, comfort: 68 },
  bus: { name: "公交", speed: 18, cost: 2, co2: 45, comfort: 72 },
  metro: { name: "地铁", speed: 34, cost: 5, co2: 18, comfort: 82 },
  car: { name: "网约车/小汽车", speed: 30, cost: 2.8, co2: 180, comfort: 90 }
};

const periodFactor = {
  peak: { car: 0.62, bus: 0.72, metro: 0.96, bike: 0.9, walk: 0.95, label: "高峰" },
  normal: { car: 1, bus: 1, metro: 1, bike: 1, walk: 1, label: "平峰" },
  night: { car: 1.08, bus: 0.82, metro: 0.9, bike: 0.78, walk: 0.82, label: "夜间" }
};

const knowledge = [
  ["方式速度", "步行 4-5 km/h，骑行 12-15 km/h，公交 15-22 km/h，地铁 30-38 km/h，小汽车受拥堵影响较大。"],
  ["碳排放系数", "步行/骑行按 0 g CO2/km 估算，地铁约 18 g/km，公交约 45 g/km，小汽车约 180 g/km。"],
  ["票价规则", "公交按 2 元起步估算，地铁按距离阶梯估算，网约车按起步价加里程费简化估算。"],
  ["服务水平", "按 V/C 比粗评：≤0.60 为 A/B，0.60-0.75 为 C，0.75-0.90 为 D，0.90-1.00 为 E，>1.00 为 F。"],
  ["公交站距", "城市公交站点常见合理间距为 400-800 m，核心区可短、外围区可长。"],
  ["改善策略", "优先考虑信号配时、公交优先、慢行隔离、停车管理、路口渠化和需求管理的组合。"]
];

const $ = (id) => document.getElementById(id);

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function money(value) {
  return `${value.toFixed(value < 10 ? 1 : 0)} 元`;
}

function minutes(value) {
  return `${Math.round(value)} 分钟`;
}

function kg(value) {
  return value < 1000 ? `${Math.round(value)} g` : `${(value / 1000).toFixed(2)} kg`;
}

function calcMode(key, distance, period) {
  const item = modeData[key];
  const factor = periodFactor[period][key];
  const speed = Math.max(2, item.speed * factor);
  const time = distance / speed * 60;
  let cost = item.cost;
  if (key === "metro") cost = 3 + Math.max(0, distance - 6) * 0.42;
  if (key === "car") cost = 12 + distance * item.cost + (period === "peak" ? 8 : 0);
  if (key === "bus") cost = distance > 15 ? 4 : 2;
  return {
    key,
    name: item.name,
    time,
    cost,
    co2: item.co2 * distance,
    comfort: item.comfort - (period === "peak" && key !== "metro" ? 8 : 0)
  };
}

function selectPlan(options, preference) {
  const scored = options.map((option) => {
    const timeScore = 100 - clamp(option.time / 1.2, 0, 100);
    const costScore = 100 - clamp(option.cost * 2, 0, 100);
    const co2Score = 100 - clamp(option.co2 / 35, 0, 100);
    const comfortScore = option.comfort;
    const weights = {
      fast: [0.55, 0.12, 0.13, 0.20],
      green: [0.18, 0.14, 0.55, 0.13],
      cheap: [0.18, 0.55, 0.15, 0.12],
      comfort: [0.24, 0.10, 0.16, 0.50]
    }[preference];
    const score = timeScore * weights[0] + costScore * weights[1] + co2Score * weights[2] + comfortScore * weights[3];
    return { ...option, score };
  });
  return scored.sort((a, b) => b.score - a.score)[0];
}

function renderMetrics(rows) {
  $("metrics").innerHTML = rows.map((row) => `
    <div class="metric-row">
      <strong>${row.name}</strong>
      <span>${minutes(row.time)}</span>
      <span>${money(row.cost)}</span>
      <span>${kg(row.co2)}</span>
    </div>
  `).join("");
}

function renderRationale(items) {
  $("rationale").innerHTML = items.map((item) => `<li>${item}</li>`).join("");
}

function planTrip() {
  const origin = $("origin").value.trim() || "起点";
  const destination = $("destination").value.trim() || "终点";
  const distance = clamp(Number($("distance").value) || 1, 0.5, 80);
  const period = $("period").value;
  const preference = document.querySelector("input[name='preference']:checked").value;
  const options = ["walk", "bike", "bus", "metro", "car"].map((key) => calcMode(key, distance, period));
  const practical = options.filter((item) => distance <= 6 || !["walk"].includes(item.key));
  const best = selectPlan(practical, preference);
  const second = practical.filter((item) => item.key !== best.key).sort((a, b) => a.time - b.time)[0];
  const routeText = best.key === "metro"
    ? "步行至最近地铁站，乘坐轨道交通主线，到站后步行或短途接驳。"
    : best.key === "bus"
      ? "步行至公交站，选择主干线路，必要时换乘一次完成到达。"
      : best.key === "car"
        ? "使用主干路快速通行，避开学校和商圈门口的短距离拥堵点。"
        : best.key === "bike"
          ? "优先选择连续慢行道，避开大型交叉口右转冲突区域。"
          : "采用连续人行道，控制中途等待时间并选择安全过街设施。";

  $("result-title").textContent = `${origin} → ${destination}`;
  $("result-subtitle").textContent = `${periodFactor[period].label} · ${distance} km · 推荐 ${best.name}`;
  $("score-value").textContent = best.score >= 80 ? "A" : best.score >= 70 ? "B" : "C";
  $("score-value").style.color = best.score >= 75 ? "var(--green)" : "var(--amber)";
  $("score-label").textContent = "推荐等级";
  $("answer").innerHTML = `
    <p>推荐采用 <strong>${best.name}</strong>。预计用时 ${minutes(best.time)}，费用约 ${money(best.cost)}，碳排放约 ${kg(best.co2)}。</p>
    <p>${routeText}</p>
    <p>备选方案可考虑 <strong>${second.name}</strong>，其主要优势是用时约 ${minutes(second.time)}，适合作为天气、班次或拥堵状态变化时的备用路径。</p>
  `;
  renderMetrics(practical.sort((a, b) => b.score - a.score).slice(0, 4));
  renderRationale([
    `当前为${periodFactor[period].label}，小汽车和公交速度按拥堵折减，地铁受影响较小。`,
    `推荐结果由时间、费用、碳排放和舒适度四项指标加权得到，当前偏好为“${document.querySelector("input[name='preference']:checked").parentElement.textContent.trim()}”。`,
    "碳排放采用课程设计知识库中的单位里程简化系数，适合做概念性比较。",
    "最终建议属于规划初筛，正式出行仍需结合实时地图、天气和运营状态确认。"
  ]);
  drawNetwork(best.key, origin, destination);
}

function losByVc(vc) {
  if (vc <= 0.6) return ["A/B", "运行顺畅"];
  if (vc <= 0.75) return ["C", "基本稳定"];
  if (vc <= 0.9) return ["D", "接近饱和"];
  if (vc <= 1) return ["E", "饱和运行"];
  return ["F", "过饱和"];
}

function assessFacility() {
  const flow = Number($("flow").value) || 0;
  const capacity = Math.max(1, Number($("capacity").value) || 1);
  const spacing = Number($("stop-spacing").value) || 0;
  const delay = Number($("delay").value) || 0;
  const note = $("facility-note").value.trim();
  const vc = flow / capacity;
  const [los, state] = losByVc(vc);
  const spacingText = spacing < 400 ? "站距偏短，可能降低公交运行速度" : spacing > 800 ? "站距偏长，可能降低步行可达性" : "站距处于常见合理范围";
  const delayLevel = delay <= 30 ? "延误较低" : delay <= 55 ? "延误中等" : "延误偏高";
  const grade = los === "A/B" || los === "C" ? "B" : los === "D" ? "C" : "D";

  $("result-title").textContent = "交通设施概念性评估";
  $("result-subtitle").textContent = `V/C=${vc.toFixed(2)} · 服务水平 ${los}`;
  $("score-value").textContent = grade;
  $("score-value").style.color = grade === "B" ? "var(--green)" : grade === "C" ? "var(--amber)" : "var(--red)";
  $("score-label").textContent = "设施等级";
  $("answer").innerHTML = `
    <p>该设施小时交通量为 ${flow} pcu/h，通行能力为 ${capacity} pcu/h，V/C 比为 <strong>${vc.toFixed(2)}</strong>，概念性服务水平为 <strong>${los}</strong>，状态判断为${state}。</p>
    <p>${spacingText}；平均延误约 ${delay} 秒，属于${delayLevel}。</p>
    <p>针对“${note}”，建议优先检查左转相位、进口道渠化、公交站位置与慢行过街冲突，并采用小步快跑的信号优化方案进行试运行。</p>
  `;
  renderMetrics([
    { name: "现状方案", time: delay, cost: vc * 10, co2: flow * 0.18 },
    { name: "信号优化", time: delay * 0.82, cost: vc * 8, co2: flow * 0.16 },
    { name: "公交优先", time: delay * 0.88, cost: vc * 7, co2: flow * 0.14 },
    { name: "慢行隔离", time: delay * 0.93, cost: vc * 6, co2: flow * 0.15 }
  ]);
  renderRationale([
    "V/C 比用于快速反映需求与通行能力的匹配程度，适合课程设计阶段的概念评估。",
    "公交站距用 400-800 m 作为常见经验范围，需结合城市区位和客流强度调整。",
    "如果右转车辆与非机动车冲突明显，应优先采用停止线前移、右转专用提示、非机动车等待区等低成本措施。",
    "若 V/C 超过 0.90，单纯信号优化的边际效果有限，需要同步做需求管理或空间重分配。"
  ]);
  drawNetwork("facility", "进口道", "交叉口");
}

function drawNetwork(active, origin = "起点", destination = "终点") {
  const canvas = $("network");
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#eef3f7";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#c8d2dc";
  ctx.lineWidth = 2;
  for (let x = 80; x < width; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 80, height);
    ctx.stroke();
  }
  for (let y = 70; y < height; y += 105) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y + 10);
    ctx.stroke();
  }

  function line(points, color, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }

  line([[80, 320], [300, 230], [520, 250], [760, 145], [1100, 115]], "#475569", 14);
  line([[120, 210], [330, 185], [560, 160], [780, 175], [1080, 250]], "#8a4fff", 8);
  line([[180, 350], [310, 300], [500, 285], [690, 240], [920, 300]], "#15803d", 6);

  const activeColor = active === "metro" ? "#8a4fff" : active === "bike" || active === "walk" ? "#15803d" : active === "facility" ? "#b42318" : "#1f6feb";
  line([[130, 335], [315, 250], [560, 242], [780, 160], [1030, 128]], activeColor, 5);

  const nodes = [
    [130, 335, origin],
    [315, 250, "换乘点"],
    [560, 242, "中心区"],
    [780, 160, "枢纽"],
    [1030, 128, destination]
  ];
  nodes.forEach(([x, y, label], index) => {
    ctx.fillStyle = index === 0 || index === nodes.length - 1 ? activeColor : "#ffffff";
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#202124";
    ctx.font = "24px Microsoft YaHei, sans-serif";
    ctx.fillText(label, x - 38, y - 25);
  });

  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fillRect(28, 26, 250, 108);
  ctx.fillStyle = "#202124";
  ctx.font = "24px Microsoft YaHei, sans-serif";
  ctx.fillText("交通网络示意", 48, 65);
  ctx.font = "18px Microsoft YaHei, sans-serif";
  ctx.fillStyle = "#475569";
  ctx.fillText("道路 / 轨道 / 慢行路径叠加", 48, 98);
}

function renderKnowledge() {
  $("kb-list").innerHTML = knowledge.map(([title, body]) => `
    <div class="kb-item"><strong>${title}</strong><span>${body}</span></div>
  `).join("");
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    $(`${tab.dataset.tab}-panel`).classList.add("active");
  });
});

$("plan-trip").addEventListener("click", planTrip);
$("assess-facility").addEventListener("click", assessFacility);
renderKnowledge();
planTrip();
