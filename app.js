const canvas = document.querySelector("#paintCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const colorInput = document.querySelector("#colorInput");
const sizeInput = document.querySelector("#sizeInput");
const sizeValue = document.querySelector("#sizeValue");
const tools = [...document.querySelectorAll("[data-tool]")];
const swatches = [...document.querySelectorAll("[data-color]")];
const undoButton = document.querySelector("#undoButton");
const redoButton = document.querySelector("#redoButton");
const clearButton = document.querySelector("#clearButton");
const downloadButton = document.querySelector("#downloadButton");
const canvasPreset = document.querySelector("#canvasPreset");
const textInput = document.querySelector("#textInput");

const state = {
  tool: "brush",
  color: colorInput.value,
  size: Number(sizeInput.value),
  drawing: false,
  start: null,
  snapshot: null,
  undoStack: [],
  redoStack: [],
};

function setupCanvas() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  saveHistory();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const source = event.touches?.[0] || event.changedTouches?.[0] || event;
  return {
    x: ((source.clientX - rect.left) / rect.width) * canvas.width,
    y: ((source.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function saveHistory() {
  state.undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
}

function restore(imageData) {
  ctx.putImageData(imageData, 0, 0);
}

function setTool(tool) {
  state.tool = tool;
  tools.forEach((button) => button.classList.toggle("is-active", button.dataset.tool === tool));
}

function drawLine(from, to) {
  ctx.strokeStyle = state.tool === "eraser" ? "#ffffff" : state.color;
  ctx.lineWidth = state.size;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawShape(start, end, preview = false) {
  if (preview && state.snapshot) restore(state.snapshot);

  ctx.strokeStyle = state.color;
  ctx.lineWidth = state.size;
  ctx.beginPath();

  if (state.tool === "line") {
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }

  if (state.tool === "rect") {
    ctx.rect(start.x, start.y, end.x - start.x, end.y - start.y);
  }

  if (state.tool === "circle") {
    const radius = Math.hypot(end.x - start.x, end.y - start.y);
    ctx.arc(start.x, start.y, radius, 0, Math.PI * 2);
  }

  ctx.stroke();
}

function floodFill(point) {
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const width = image.width;
  const targetX = Math.floor(point.x);
  const targetY = Math.floor(point.y);
  const targetIndex = (targetY * width + targetX) * 4;
  const target = data.slice(targetIndex, targetIndex + 4);
  const fill = hexToRgba(state.color);

  if (colorsMatch(target, fill)) return;

  const stack = [[targetX, targetY]];
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
    const index = (y * width + x) * 4;
    if (!colorsMatch(data.slice(index, index + 4), target)) continue;

    data[index] = fill[0];
    data[index + 1] = fill[1];
    data[index + 2] = fill[2];
    data[index + 3] = 255;

    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  ctx.putImageData(image, 0, 0);
}

function colorsMatch(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function hexToRgba(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
    255,
  ];
}

function pickColor(point) {
  const pixel = ctx.getImageData(Math.floor(point.x), Math.floor(point.y), 1, 1).data;
  state.color = `#${[pixel[0], pixel[1], pixel[2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  colorInput.value = state.color;
}

function showTextInput(point) {
  const rect = canvas.getBoundingClientRect();
  const wrapRect = canvas.parentElement.getBoundingClientRect();
  textInput.style.left = `${rect.left - wrapRect.left + (point.x / canvas.width) * rect.width}px`;
  textInput.style.top = `${rect.top - wrapRect.top + (point.y / canvas.height) * rect.height}px`;
  textInput.style.display = "block";
  textInput.value = "";
  textInput.focus();
  textInput.dataset.x = point.x;
  textInput.dataset.y = point.y;
}

function commitText() {
  if (textInput.style.display === "none") return;
  const text = textInput.value.trim();
  if (text) {
    ctx.fillStyle = state.color;
    ctx.font = `${Math.max(14, state.size * 3)}px Segoe UI, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(text, Number(textInput.dataset.x), Number(textInput.dataset.y));
    saveHistory();
  }
  textInput.style.display = "none";
  textInput.value = "";
}

function pointerDown(event) {
  event.preventDefault();
  const point = canvasPoint(event);

  if (state.tool === "fill") {
    floodFill(point);
    saveHistory();
    return;
  }

  if (state.tool === "picker") {
    pickColor(point);
    setTool("brush");
    return;
  }

  if (state.tool === "text") {
    showTextInput(point);
    return;
  }

  state.drawing = true;
  state.start = point;
  state.snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function pointerMove(event) {
  if (!state.drawing) return;
  event.preventDefault();
  const point = canvasPoint(event);

  if (state.tool === "brush" || state.tool === "eraser") {
    drawLine(state.start, point);
    state.start = point;
  } else {
    drawShape(state.start, point, true);
  }
}

function pointerUp(event) {
  if (!state.drawing) return;
  event.preventDefault();

  if (["line", "rect", "circle"].includes(state.tool)) {
    drawShape(state.start, canvasPoint(event), true);
  }

  state.drawing = false;
  state.snapshot = null;
  saveHistory();
}

tools.forEach((button) => button.addEventListener("click", () => setTool(button.dataset.tool)));

swatches.forEach((button) => {
  button.addEventListener("click", () => {
    state.color = button.dataset.color;
    colorInput.value = state.color;
  });
});

colorInput.addEventListener("input", (event) => {
  state.color = event.target.value;
});

sizeInput.addEventListener("input", (event) => {
  state.size = Number(event.target.value);
  sizeValue.textContent = state.size;
});

undoButton.addEventListener("click", () => {
  if (state.undoStack.length <= 1) return;
  state.redoStack.push(state.undoStack.pop());
  restore(state.undoStack[state.undoStack.length - 1]);
});

redoButton.addEventListener("click", () => {
  const image = state.redoStack.pop();
  if (!image) return;
  state.undoStack.push(image);
  restore(image);
});

clearButton.addEventListener("click", () => {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  saveHistory();
});

downloadButton.addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = "paint-pad.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
});

canvasPreset.addEventListener("change", (event) => {
  const [width, height] = event.target.value.split("x").map(Number);
  canvas.width = width;
  canvas.height = height;
  state.undoStack = [];
  state.redoStack = [];
  setupCanvas();
});

textInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") commitText();
  if (event.key === "Escape") textInput.style.display = "none";
});
textInput.addEventListener("blur", commitText);

canvas.addEventListener("mousedown", pointerDown);
canvas.addEventListener("mousemove", pointerMove);
window.addEventListener("mouseup", pointerUp);
canvas.addEventListener("touchstart", pointerDown, { passive: false });
canvas.addEventListener("touchmove", pointerMove, { passive: false });
window.addEventListener("touchend", pointerUp, { passive: false });

setupCanvas();
