const canvas = document.getElementById("groverCanvas");
const ctx = canvas.getContext("2d");
const cx = 300, cy = 300, R = 220;

let data = [];
let tIndex = 0;
let phase = 0; 
let animating = false;
let auto = false;
let paused = false;

let currentAngle = 0;
let startAngle = 0;
let targetAngle = 0;
let progress = 0;
let Op = 1;
let bestRecord = null;
let initialThetaGlobal = 0;

function toDegrees(rad) { return rad * 180 / Math.PI; }
function toRadians(deg) { return deg * Math.PI / 180; }

function computeData(N, M, threshold) {
    const theta0 = Math.asin(Math.sqrt(M / N)) * 180 / Math.PI;
    initialThetaGlobal = theta0;
    let theta = theta0;
    data = [];
    bestRecord = null;
    
    for (let t = 0; t < 100; t++) {
        let neg = -theta;
        let nextTheta = (2 * theta0 + theta); 
        let p = Math.sin(toRadians(theta)) ** 2;
        
        let record = { t, theta, neg, nextTheta, p, theta_t_rad: toRadians(theta) };
        data.push(record);

        // 追蹤並更新最高機率紀錄
        if (!bestRecord || p > bestRecord.p) {
            bestRecord = record;
        }

        if (p >= threshold) break;
        theta = nextTheta;
    }
}

function drawScene(arcFrac = 0) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let d = data[tIndex];
    if (!d) return;

    // 1. 座標軸與圓形
    ctx.strokeStyle = "#999";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R - 20, cy); ctx.lineTo(cx + R + 20, cy); // X 軸
    ctx.moveTo(cx, cy - R - 20); ctx.lineTo(cx, cy + R + 20); // Y 軸
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // --- 新增標籤部分 ---
    ctx.font = "16px Arial";
    ctx.fillStyle = "#333";
    // |0⟩ 放在正 X 軸末端 (代表 Alpha 軸)
    ctx.fillText("|O⟩", cx + R + 10, cy + 5);
    // |I⟩ 放在正 Y 軸頂端 (代表 Beta 軸，即解的空間)
    ctx.fillText("|I⟩", cx - 15, cy - R - 20);
    // -------------------

    // 2. 初始參考線 (t=0)
    drawInitialReference();

    // 3. 繪製物理旋轉弧線
    if (phase === 1) drawArc(d.theta, d.neg, arcFrac, "orange");
    if (phase === 2) drawArc(d.neg, d.nextTheta, arcFrac, "green");

    // 4. 繪製目前向量 (若為最後一步且為最高機率點則用特殊顏色標示)
    let isLastStep = (tIndex === data.length - 1 && phase === 0);
    drawVector(currentAngle, isLastStep ? "#28a745" : "#007bff");
}

function drawInitialReference() {
    let rad = toRadians(initialThetaGlobal);
    let x = cx + R * Math.cos(rad);
    let y = cy - R * Math.sin(rad);

    ctx.save();
    ctx.strokeStyle = "rgba(255, 0, 0, 0.5)"; 
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = "red";
    ctx.font = "14px Arial";
    ctx.fillText("標準線", x + 5, y - 5);
    ctx.restore();
}

function drawVector(angle, color) {
    let rad = toRadians(angle);
    let x = cx + R * Math.cos(rad);
    let y = cy - R * Math.sin(rad);

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
}

function drawArc(a1, a2, frac, color) {
    let r = R - 40;
    let start = -toRadians(a1);
    let end = start + (-toRadians(a2 - a1)) * frac;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, end, a2 > a1);
    ctx.stroke();
}

function animate() {
    if (!animating) return;
    progress += 0.025; 
    if (progress > 1) progress = 1;

    currentAngle = startAngle + (targetAngle - startAngle) * progress;
    drawScene(progress);

    if (progress >= 1) {
        animating = false;
        currentAngle = targetAngle;
        drawScene(1);
        if (auto && !paused) setTimeout(nextStep, 600);
    } else {
        requestAnimationFrame(animate);
    }
}

function nextStep() {
    if (animating || tIndex >= data.length) return;
    let d = data[tIndex];

    if (phase === 0) {
        phase = 1; startAngle = d.theta; targetAngle = d.neg; progress = 0;
        animating = true; requestAnimationFrame(animate);
        document.getElementById("status").innerText = `t=${d.t}: Oracle 反射`;
    } else if (phase === 1) {
        phase = 2; startAngle = d.neg; targetAngle = d.nextTheta; progress = 0;
        animating = true; requestAnimationFrame(animate);
        document.getElementById("status").innerText = `t=${d.t}: Diffusion 旋轉`;
    } else {
        addTableRow(d);
        
        // 核心邏輯：判斷是否達到演算法終點
        if (d.t === data[data.length - 1].t) {
            // 強制將狀態向量移回「最高機率」的角度
            currentAngle = bestRecord.theta;
            drawScene();
            
            document.getElementById("status").innerText = "執行完畢：已停在最高機率狀態";
            displayBestResult();
            auto = false; 
            return;
        }
        
        phase = 0; 
        tIndex++;
        currentAngle = data[tIndex].theta;
        drawScene();
        if (auto && !paused) nextStep();
    }
}

function addTableRow(d) {
    const tbody = document.querySelector("#iterationTable tbody");
    const row = tbody.insertRow();
    
    if (bestRecord && d.t === bestRecord.t) {
        row.className = "best-row";
    }

    row.insertCell().textContent = d.t;
    row.insertCell().textContent = (d.theta % 360).toFixed(2) + "°";
    row.insertCell().textContent = d.p.toFixed(6);
    row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    
    displayBestResult();
}

function displayBestResult() {
    const el = document.getElementById('bestResult');
    if (bestRecord) {
        el.innerHTML = `
            <p style="color: #155724; font-size: 1.1em;">★ 搜尋成功 ★</p>
            <p>最高機率 = ${bestRecord.p.toFixed(6)}</p>
            <p>發生在迭代次數 t = ${bestRecord.t}</p>
            <p>此時角度 θ ≈ ${((toDegrees(bestRecord.theta_t_rad) % 360 + 360) % 360).toFixed(4)}°</p>
        `;
    }
}

function autoPlay() {
    if (tIndex >= data.length) init();
    auto = true; paused = false; nextStep();
}

function pausePlay() { 
    paused = true; auto = false; 
    document.getElementById("status").innerText = "已暫停"; 
}

function init() {
    const N = +document.getElementById("N").value;
    const M = +document.getElementById("M").value;
    const opInput = document.getElementById("Op").value;
    Op = opInput === "" ? 1.0 : +opInput;

    if (M >= N) { alert("解的數量 M 必須小於總數 N"); return; }

    computeData(N, M, Op);
    tIndex = 0; phase = 0; auto = false; paused = false;
    currentAngle = data[0].theta;
    document.querySelector("#iterationTable tbody").innerHTML = "";
    document.getElementById("bestResult").innerHTML = "<p>準備就緒...</p>";
    document.getElementById("status").innerText = "初始化完成";
    drawScene();
}

function resetForm() { location.reload(); }

window.onload = init;