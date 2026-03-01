/* =========================
   SCREEN CONTROL
========================= */
const screens = ["home", "scan", "verify", "result"];
const show = id => {
  screens.forEach(s =>
    document.getElementById(s).classList.remove("active")
  );
  document.getElementById(id).classList.add("active");
};

/* =========================
   VOICE OUTPUT
========================= */
function speak(text, cb) {
  speechSynthesis.cancel();
  const msg = new SpeechSynthesisUtterance(text);
  msg.lang = "en-IN";
  msg.rate = 0.95;
  msg.onend = () => cb && cb();
  speechSynthesis.speak(msg);
}

/* =========================
   SPEECH INPUT (SAFE)
========================= */
function listen(cb) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR();
  r.lang = "en-IN";
  r.interimResults = false;
  r.maxAlternatives = 1;

  r.onresult = e =>
    cb(e.results[0][0].transcript.toLowerCase());

  r.onerror = () => r.start();
  r.start();
}

/* =========================
   GLOBAL STATE
========================= */
let micUnlocked = false;
let merchant = "";
let amount = "";

/* =========================
   MIC UNLOCK (MANDATORY)
========================= */
function unlockMic() {
  if (micUnlocked) return;
  micUnlocked = true;

  speak(
    "Microphone activated. Say pay to start payment.",
    waitForPay
  );
}

/* =========================
   HOME
========================= */
function waitForPay() {
  listen(text => {
    console.log("HOME:", text);
    if (text.includes("pay")) {
      show("scan");
      speak("Opening camera. Scan the QR code.", startCamera);
    } else {
      speak("Please say pay.", waitForPay);
    }
  });
}

document.getElementById("startPay").onclick = () => {
  unlockMic();
};

/* =========================
   CAMERA + QR
========================= */
const video = document.getElementById("camera");
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d");
let scanning = false;

async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "environment" }
  });
  video.srcObject = stream;
  scanning = true;
  scanLoop();
}

function stopCamera() {
  scanning = false;
  video.srcObject?.getTracks().forEach(t => t.stop());
}

function scanLoop() {
  if (!scanning) return;

  if (video.readyState !== video.HAVE_ENOUGH_DATA) {
    requestAnimationFrame(scanLoop);
    return;
  }

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const qr = jsQR(img.data, canvas.width, canvas.height);

  if (qr) {
    scanning = false;
    stopCamera();
    onQRDetected(qr.data);
    return;
  }

  requestAnimationFrame(scanLoop);
}

/* =========================
   QR HANDLING
========================= */
function parseQR(data) {
  try {
    const p = new URLSearchParams(data.split("?")[1]);
    return p.get("pn") || "Unknown Merchant";
  } catch {
    return "Unknown Merchant";
  }
}

function onQRDetected(data) {
  merchant = parseQR(data);
  document.getElementById("merchant").innerText = merchant;
  show("verify");
  askAmount();
}

/* =========================
   AMOUNT (VOICE FIXED)
========================= */
function askAmount() {
  speak(`Payment to ${merchant}. Say the amount.`, () => {
    listen(text => {
      console.log("AMOUNT:", text);
      const n = text.match(/\d+/);
      if (!n) {
        speak("I did not hear the amount. Please repeat.", askAmount);
        return;
      }
      amount = n[0];
      document.getElementById("amount").innerText = amount;
      askConfirm();
    });
  });
}

/* =========================
   CONFIRM / CANCEL
========================= */
function askConfirm() {
  speak(
    `Pay ${amount} rupees to ${merchant}. Say confirm or cancel.`,
    () => {
      listen(text => {
        if (text.includes("confirm")) success();
        else if (text.includes("cancel")) cancel();
        else askConfirm();
      });
    }
  );
}

/* =========================
   RESULT
========================= */
function success() {
  speak("Payment successful");
  show("result");
}

function cancel() {
  speak("Payment cancelled");
  show("home");
}

document.getElementById("backHome").onclick = () => show("home");