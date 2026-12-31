// =========================================================
// JARVIS — Standalone WhatsApp AI Agent (app.js)
// 3-Tier Male Hindi Voice: Rudra -> Arlo -> hi-in-x-hie-local
// =========================================================

const DEFAULT_CONFIG = {
  botName: "Jarvis",
  stealthKeyword: "hold that file",
  elevenKey: "",
  elevenVoiceId: "gMRjEAcWCvjoyqIfZqlp", // Rudra
  shortLimit: 120,
  geminiKey: "",
  geminiVoice: "Arlo",
  offlineVoiceName: "hi-in-x-hie-local",
  offlinePitch: 0.85,
  offlineRate: 0.95,
  quietHours: false,
  earphonesConnected: false
};

let config = JSON.parse(localStorage.getItem("jarvis_config") || "null") || { ...DEFAULT_CONFIG };
let briefs = JSON.parse(localStorage.getItem("jarvis_briefs") || "[]");
let deadlines = JSON.parse(localStorage.getItem("jarvis_deadlines") || "[]");
let vips = JSON.parse(localStorage.getItem("jarvis_vips") || '[{"name":"Adi","limit":30},{"name":"Priyadarshan","limit":30}]');
let pendingSendTimer = null;

// ---- DOM HELPERS ----
const $ = (id) => document.getElementById(id);
const orb = $("jarvisOrb");
const liveTranscript = $("liveTranscript");
const statusSubtitle = $("statusSubtitle");

function setCoreState(label, active = false) {
  statusSubtitle.textContent = `${config.botName.toUpperCase()} • ${label.toUpperCase()}`;
  orb.classList.toggle("active", active);
}

// ---- TABS ----
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// ---- 3-TIER MALE HINDI VOICE ENGINE ----
async function speakJarvis(text) {
  liveTranscript.textContent = `"${text}"`;
  setCoreState("Speaking", true);

  const isShort = text.length < Number(config.shortLimit || 120);

  // Tier 1: ElevenLabs Rudra (for short alerts <120 chars)
  if (isShort && config.elevenKey) {
    const ok = await speakElevenLabs(text);
    if (ok) return onSpeakComplete();
  }

  // Tier 2: Gemini Voice Arlo (long summaries or Tier 1 failover)
  if (config.geminiKey) {
    const ok = await speakGeminiTTS(text);
    if (ok) return onSpeakComplete();
  }

  // Tier 3: Local Android hi-in-x-hie-local male voice (offline safety net)
  speakOfflineHindi(text);
}

async function speakElevenLabs(text) {
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${config.elevenVoiceId}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": config.elevenKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_flash_v2_5",
          voice_settings: {
            stability: 0.75,
            similarity_boost: 0.80,
            speed: 0.92
          }
        })
      }
    );
    if (!res.ok) return false;
    const blob = await res.blob();
    const audio = new Audio(URL.createObjectURL(blob));
    await audio.play();
    await new Promise((resolve) => (audio.onended = resolve));
    return true;
  } catch {
    return false;
  }
}

async function speakGeminiTTS(text) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent?key=${config.geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: config.geminiVoice || "Arlo" }
              }
            }
          }
        })
      }
    );
    if (!res.ok) return false;
    const data = await res.json();
    const base64Audio = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) return false;
    const audio = new Audio(`data:audio/wav;base64,${base64Audio}`);
    await audio.play();
    await new Promise((resolve) => (audio.onended = resolve));
    return true;
  } catch {
    return false;
  }
}

function speakOfflineHindi(text) {
  // Native Capacitor Android bridge hook for hi-in-x-hie-local
  if (window.JarvisNative && typeof window.JarvisNative.speakOffline === "function") {
    window.JarvisNative.speakOffline(
      text,
      config.offlineVoiceName,
      config.offlinePitch,
      config.offlineRate
    );
    return;
  }
  // Browser preview fallback
  if ("speechSynthesis" in window) {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "hi-IN";
    utter.pitch = config.offlinePitch;
    utter.rate = config.offlineRate;
    utter.onend = onSpeakComplete;
    speechSynthesis.speak(utter);
  } else {
    onSpeakComplete();
  }
}

function onSpeakComplete() {
  setCoreState("Listening", false);
  // Auto-open hands-free mic loop (Android SpeechRecognizer bridge)
  if (window.JarvisNative && typeof window.JarvisNative.startListening === "function") {
    window.JarvisNative.startListening();
  }
}

// ---- 3-SECOND UNDO / CANCEL WINDOW FOR REMOTEINPUT REPLIES ----
function queueWhatsAppReply(chatName, messageText) {
  const banner = $("undoBanner");
  $("undoBannerText").textContent = `Sending to ${chatName} in 3s: "${messageText}"`;
  banner.classList.remove("hidden");

  clearTimeout(pendingSendTimer);
  pendingSendTimer = setTimeout(() => {
    banner.classList.add("hidden");
    if (window.JarvisNative?.sendWhatsAppReply) {
      window.JarvisNative.sendWhatsAppReply(chatName, messageText);
    }
    speakJarvis("Confirmed and sent, sir.");
  }, 3000);
}

$("btnCancelSend").addEventListener("click", () => {
  clearTimeout(pendingSendTimer);
  $("undoBanner").classList.add("hidden");
  speakJarvis("Cancelled, sir.");
});

// ---- BUTTON ACTIONS ----
$("btnSimulateUrgent").addEventListener("click", () => {
  // Strict bystander privacy: never leaks sender name or message content
  speakJarvis("Sir, there is something important that needs your attention.");
});

$("btnTestVoice").addEventListener("click", () => {
  speakJarvis("सर, एक ज़रूरी मैसेज आया है। क्या मैं इसे पढ़कर सुनाऊँ?");
});

$("btnCatchMeUp").addEventListener("click", () => {
  if (!briefs.length) {
    return speakJarvis("All quiet, sir. No urgent briefs waiting for you.");
  }
  const digest = briefs.slice(0, 3).map((b) => `${b.sender}: ${b.summary}`).join(". ");
  speakJarvis(`Here is your catch-up digest, sir. ${digest}`);
});

$("btnHealthCheck").addEventListener("click", () => {
  const keyStatus = config.geminiKey ? "Gemini synced" : "Gemini key missing";
  const elevenStatus = config.elevenKey ? "Rudra active" : "Rudra standby";
  speakJarvis(`Status check complete. ${elevenStatus}, ${keyStatus}, stealth mode active.`);
});

// ---- SETTINGS & VIPS ----
function loadSettingsUI() {
  $("cfgBotName").value = config.botName;
  $("cfgStealthKeyword").value = config.stealthKeyword;
  $("cfgElevenKey").value = config.elevenKey;
  $("cfgElevenVoiceId").value = config.elevenVoiceId;
  $("cfgShortLimit").value = config.shortLimit;
  $("cfgGeminiKey").value = config.geminiKey;
  $("cfgGeminiVoice").value = config.geminiVoice;
}

$("btnSaveSettings").addEventListener("click", () => {
  config.botName = $("cfgBotName").value.trim() || "Jarvis";
  config.stealthKeyword = $("cfgStealthKeyword").value.trim();
  config.elevenKey = $("cfgElevenKey").value.trim();
  config.elevenVoiceId = $("cfgElevenVoiceId").value.trim() || "gMRjEAcWCvjoyqIfZqlp";
  config.shortLimit = Number($("cfgShortLimit").value) || 120;
  config.geminiKey = $("cfgGeminiKey").value.trim();
  config.geminiVoice = $("cfgGeminiVoice").value.trim() || "Arlo";

  localStorage.setItem("jarvis_config", JSON.stringify(config));
  if (window.JarvisNative?.syncConfig) {
    window.JarvisNative.syncConfig(JSON.stringify(config));
  }
  speakJarvis("Settings saved and synced, sir.");
});

function renderVips() {
  const box = $("vipList");
  box.innerHTML = vips.length
    ? vips.map((v) => `<div class="item-row"><strong>${v.name}</strong> — Memory limit: ${v.limit} days</div>`).join("")
    : `<p class="muted">No VIPs added yet.</p>`;
}

$("btnAddVip").addEventListener("click", () => {
  const name = $("vipNameInput").value.trim();
  const limit = Number($("vipLimitInput").value) || 30;
  if (!name) return;
  vips.push({ name, limit });
  localStorage.setItem("jarvis_vips", JSON.stringify(vips));
  $("vipNameInput").value = "";
  renderVips();
  speakJarvis(`${name} added to your VIP list, sir.`);
});

loadSettingsUI();
renderVips();