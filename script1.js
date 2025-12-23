// === 全域變數與常數設定 ===
const CANVAS = document.getElementById('groverCanvas');
const CTX = CANVAS ? CANVAS.getContext('2d') : null;
const CENTER_X = CANVAS ? CANVAS.width / 2 : 0;
const CENTER_Y = CANVAS ? CANVAS.height / 2 : 0;
const RADIUS = CANVAS ? 150 : 0;
const PADDING = 50;

// 顏色定義
const INITIAL_LINE_COLOR = "#cccccc"; // 初始線 (灰色實體)
const TRACE_LINE_COLOR = "#bbbbbb";    // 前一步痕跡 (灰色虛線)
const INITIAL_STATE_COLOR = "red";    // t=0 顏色
const ORACLE_STATE_COLOR = "orange";  // Oracle 反射顏色
const FINAL_STATE_COLOR = "green";    // 迭代完成顏色

// 動態參數
const PAUSE_TIME = 2000;         
const ANIMATION_DURATION = 2000; 
const FRAME_RATE = 60;

// 動態控制變數
let INITIAL_THETA_GLOBAL = null;
let THRESHOLD_OP_GLOBAL = null;
let isAnimating = false; // 用於控制動畫是否中斷
let currentAnimationFrame = null;

/** 輔助函數 **/
function toDegrees(radians) { return radians * 180 / Math.PI; }

/**
 * 繪製 Grover 幾何圖示
 */
function drawGroverState(theta_rad, t, step_label, color, prev_theta_rad = null) {
    if (!CTX) return;

    // 1. 清空與基礎繪製 (座標軸、圓)
    CTX.clearRect(0, 0, CANVAS.width, CANVAS.height);
    CTX.strokeStyle = "#999999";
    CTX.lineWidth = 1;
    CTX.beginPath();
    CTX.moveTo(CENTER_X - RADIUS - PADDING, CENTER_Y);
    CTX.lineTo(CENTER_X + RADIUS + PADDING, CENTER_Y);
    CTX.moveTo(CENTER_X, CENTER_Y + RADIUS + PADDING);
    CTX.lineTo(CENTER_X, CENTER_Y - RADIUS - PADDING);
    CTX.stroke();

    CTX.font = "14px Arial";
    CTX.fillStyle = "#333";
    CTX.fillText("|0⟩", CENTER_X + RADIUS + 10, CENTER_Y + 5);
    CTX.fillText("|I⟩", CENTER_X - 15, CENTER_Y - RADIUS - 20);

    CTX.beginPath();
    CTX.arc(CENTER_X, CENTER_Y, RADIUS, 0, 2 * Math.PI);
    CTX.strokeStyle = "#4a4a4a";
    CTX.lineWidth = 2;
    CTX.stroke();

    // 2. 灰色實體初始線 (t=0)
    if (INITIAL_THETA_GLOBAL !== null) {
        const initX = CENTER_X + RADIUS * Math.cos(INITIAL_THETA_GLOBAL);
        const initY = CENTER_Y - RADIUS * Math.sin(INITIAL_THETA_GLOBAL);
        CTX.strokeStyle = INITIAL_LINE_COLOR;
        CTX.lineWidth = 2;
        CTX.beginPath();
        CTX.moveTo(CENTER_X, CENTER_Y);
        CTX.lineTo(initX, initY);
        CTX.stroke();
        CTX.fillStyle = "#aaaaaa";
        CTX.fillText("標準線", initX + 5, initY - 5);
    }

    // 3. 前一步虛線痕跡
    if (prev_theta_rad !== null) {
        const prevX = CENTER_X + RADIUS * Math.cos(prev_theta_rad);
        const prevY = CENTER_Y - RADIUS * Math.sin(prev_theta_rad);
        CTX.setLineDash([5, 5]);
        CTX.strokeStyle = TRACE_LINE_COLOR;
        CTX.lineWidth = 1.5;
        CTX.beginPath();
        CTX.moveTo(CENTER_X, CENTER_Y);
        CTX.lineTo(prevX, prevY);
        CTX.stroke();
        CTX.setLineDash([]);
        CTX.fillStyle = "#999999";
        CTX.fillText("前一步", prevX + 5, prevY + 15);
    }

    // 4. 當前動態向量
    const endX = CENTER_X + RADIUS * Math.cos(theta_rad);
    const endY = CENTER_Y - RADIUS * Math.sin(theta_rad);
    CTX.beginPath();
    CTX.moveTo(CENTER_X, CENTER_Y);
    CTX.lineTo(endX, endY);
    CTX.strokeStyle = color;
    CTX.lineWidth = 3;
    CTX.stroke();
    CTX.beginPath();
    CTX.arc(endX, endY, 5, 0, 2 * Math.PI);
    CTX.fillStyle = color;
    CTX.fill();

    // 5. 資訊文字
    const angle_deg = toDegrees(theta_rad);
    CTX.fillStyle = "#555";
    CTX.font = "13px Arial";
    CTX.fillText(`t=${t}`, CENTER_X + 10, CENTER_Y + 20);
    CTX.fillText(`θ ≈ ${(angle_deg % 360).toFixed(2)}°`, CENTER_X + RADIUS * 0.4 + 5, CENTER_Y - RADIUS * 0.1);

    CTX.fillStyle = color;
    CTX.font = "bold 16px Arial";
    CTX.fillText(step_label, CENTER_X - RADIUS, CENTER_Y - RADIUS - 25);
}

/**
 * 執行演算法
 */
async function runGrover() {
    // 如果正在運行，先停止舊的動畫
    if (isAnimating) {
        isAnimating = false;
        await new Promise(r => setTimeout(r, 100)); // 等待上一個 Loop 結束
    }

    const N = parseFloat(document.getElementById('N').value);
    const M = parseFloat(document.getElementById('M').value);
    const Op_str = document.getElementById('Op').value.trim();

    if (isNaN(N) || N <= 0 || isNaN(M) || M <= 0 || M > N) {
        alert("請輸入有效的 N 和 M。");
        return;
    }

    const initial_theta_rad = Math.asin(Math.sqrt(M / N));
    INITIAL_THETA_GLOBAL = initial_theta_rad;
    THRESHOLD_OP_GLOBAL = Op_str === "" ? null : parseFloat(Op_str);

    let records = [];
    let bestRecord = null;
    const two_theta_rad = 2 * initial_theta_rad;

    // t=0
    records.push({
        t: 0, theta_t_rad: initial_theta_rad,
        p: Math.sin(initial_theta_rad) ** 2, label: "t=0 初始狀態",
        color: INITIAL_STATE_COLOR, pause: true, is_final_t: true, prev_theta: null
    });
    bestRecord = records[0];

    const isMode2 = THRESHOLD_OP_GLOBAL === null;
    let T = Math.round((Math.PI / 2 - initial_theta_rad) / two_theta_rad);
    let max_t = isMode2 ? T + 1 : 30;

    for (let t = 1; t <= max_t; t++) {
        const prev_theta_rad = (2 * (t - 1) + 1) * initial_theta_rad;
        const next_theta_rad = (2 * t + 1) * initial_theta_rad;

        records.push({
            t: t, substep: 1, start_rad: prev_theta_rad, end_rad: -prev_theta_rad,
            theta_t_rad: -prev_theta_rad, label: `t=${t} Oracle (反射)`,
            color: ORACLE_STATE_COLOR, animate: true, pause: true, prev_theta: prev_theta_rad
        });

        const current_final = {
            t: t, substep: 2, start_rad: -prev_theta_rad, end_rad: next_theta_rad,
            theta_t_rad: next_theta_rad, p: Math.sin(next_theta_rad) ** 2,
            label: `t=${t} 振幅放大 (旋轉)`, color: FINAL_STATE_COLOR,
            is_final_t: true, animate: true, pause: true, prev_theta: -prev_theta_rad
        };

        if (isMode2 && t === T) {
            current_final.note = "理論最佳迭代次數 T";
        } else if (!isMode2 && current_final.p >= THRESHOLD_OP_GLOBAL) {
            current_final.note = `達到閾值 = ${THRESHOLD_OP_GLOBAL} 以上`;
            records.push(current_final);
            if (current_final.p > bestRecord.p) bestRecord = current_final;
            break; 
        }

        records.push(current_final);
        if (current_final.p > bestRecord.p) bestRecord = current_final;
        if (isMode2 && t === max_t) break;
    }

    updateTable(records.filter(r => r.is_final_t || r.t === 0), bestRecord);
    displayBestResult(bestRecord);
    
    isAnimating = true;
    await animateGrover(records, bestRecord);
}

/** 動畫核心 **/
function runRotationAnimation(record) {
    return new Promise(resolve => {
        const frames = Math.round(ANIMATION_DURATION / (1000 / FRAME_RATE));
        let frameCount = 0;
        function drawFrame() {
            if (!isAnimating) {
                resolve(); // 如果 Reset 被按下，立即結束 Promise
                return;
            }
            if (frameCount >= frames) {
                drawGroverState(record.end_rad, record.t, record.label, record.color, record.prev_theta);
                resolve();
                return;
            }
            const ratio = frameCount / frames;
            const currentRad = record.start_rad + (record.end_rad - record.start_rad) * ratio;
            drawGroverState(currentRad, record.t, record.label, record.color, record.prev_theta);
            frameCount++;
            currentAnimationFrame = requestAnimationFrame(drawFrame);
        }
        drawFrame();
    });
}

async function animateGrover(records, bestRecord) {
    if (!CANVAS) return;
    for (const record of records) {
        if (!isAnimating) break; // 檢查是否已 Reset

        const rows = document.querySelectorAll('#iterationTable tbody tr');
        rows.forEach(r => r.classList.remove('current-row'));
        if (record.is_final_t || record.t === 0) {
            const row = Array.from(rows).find(r => r.cells[0].textContent == record.t);
            if (row) row.classList.add('current-row');
        }

        if (record.animate) {
            await runRotationAnimation(record);
        } else {
            drawGroverState(record.theta_t_rad, record.t, record.label, record.color, record.prev_theta);
        }
        
        if (record.pause && isAnimating) {
            await new Promise(r => setTimeout(r, PAUSE_TIME));
        }
    }
    if (isAnimating && bestRecord) {
        drawGroverState(bestRecord.theta_t_rad, bestRecord.t, `最終停留: t=${bestRecord.t}`, INITIAL_STATE_COLOR, INITIAL_THETA_GLOBAL);
    }
    isAnimating = false;
}

function updateTable(records, bestRecord) {
    const tbody = document.querySelector('#iterationTable tbody');
    tbody.innerHTML = '';
    records.forEach(r => {
        const row = tbody.insertRow();
        row.insertCell().textContent = r.t;
        let deg = (toDegrees(r.theta_t_rad) % 360 + 360) % 360;
        row.insertCell().textContent = deg.toFixed(4) + (r.note ? ` (${r.note})` : '');
        row.insertCell().textContent = r.p.toFixed(6);
        if (r.t === bestRecord.t) row.classList.add('best-row');
    });
}

function displayBestResult(bestRecord) {
    const el = document.getElementById('bestResult');
    if (bestRecord) {
        el.innerHTML = `
            <p>最高機率 = ${bestRecord.p.toFixed(6)}</p>
            <p>發生在迭代次數 t = ${bestRecord.t}</p>
            <p>此時角度 θ ≈ ${((toDegrees(bestRecord.theta_t_rad) % 360 + 360) % 360).toFixed(4)}°</p>
        `;
    } else {
        el.innerHTML = '';
    }
}

/** * Reset 功能：立即清空所有狀態與動畫
 */
function resetForm() {
    isAnimating = false; // 停止動畫迴圈
    cancelAnimationFrame(currentAnimationFrame); // 取消下一幀繪製
    
    // 清空輸入
    document.getElementById('N').value = '4';
    document.getElementById('M').value = '1';
    document.getElementById('Op').value = '';
    
    // 清空變數與畫布
    INITIAL_THETA_GLOBAL = null;
    THRESHOLD_OP_GLOBAL = null;
    if (CTX) CTX.clearRect(0, 0, CANVAS.width, CANVAS.height);
    
    // 清空 UI 元件
    document.querySelector('#iterationTable tbody').innerHTML = '';
    document.getElementById('bestResult').innerHTML = '';
    
    // 繪製初始等待狀態
    if (CTX) drawGroverState(0, 0, "等待輸入", "#ccc");
}

document.addEventListener('DOMContentLoaded', resetForm);