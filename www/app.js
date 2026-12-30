// === DOM REFERENCES ===
const sidebar = document.getElementById("sidebar");
const menuToggle = document.getElementById("menuToggle");
const pageTitle = document.getElementById("pageTitle");
const navBtns = document.querySelectorAll(".nav-btn");
const views = document.querySelectorAll(".view");

const contactNameInput = document.getElementById("contactNameInput");
const chatType = document.getElementById("chatType");
const chatInput = document.getElementById("chatInput");
const mediaInput = document.getElementById("mediaInput");
const fileName = document.getElementById("fileName");
const analyzeBtn = document.getElementById("analyzeBtn");
const resultCard = document.getElementById("resultCard");
const resultBadge = document.getElementById("resultBadge");
const resultOutput = document.getElementById("resultOutput");
const copyBtn = document.getElementById("copyBtn");

const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const copyAllGeminiBtn = document.getElementById("copyAllGeminiBtn");
const exportMdBtn = document.getElementById("exportMdBtn");
const filterBtns = document.querySelectorAll(".filter-btn");

const contactsList = document.getElementById("contactsList");
const storageUsageText = document.getElementById("storageUsageText");
const cleanupStorageBtn = document.getElementById("cleanupStorageBtn");

const apiKeyInput = document.getElementById("apiKeyInput");
const stealthKeywordInput = document.getElementById("stealthKeywordInput");
const defaultLimitInput = document.getElementById("defaultLimitInput");
const skillsInput = document.getElementById("skillsInput");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const settingsStatus = document.getElementById("settingsStatus");

const jarvisStatus = document.getElementById("jarvisStatus");
const jarvisTestBtn = document.getElementById("jarvisTestBtn");
const jarvisListenBtn = document.getElementById("jarvisListenBtn");
const jarvisReplyBtn = document.getElementById("jarvisReplyBtn");
const jarvisCommandBtn = document.getElementById("jarvisCommandBtn");

// === CONSTANTS & STATE ===
const SETTINGS_KEY = "jarvis_settings";
const MEMORY_KEY = "jarvis_contact_memory";
const HISTORY_KEY = "jarvis_history";
const QUEUE_KEY = "jarvis_queue";
const STORAGE_LIMIT_BYTES = 2 * 1024 * 1024;

const DEFAULT_SKILLS =
  "Prithviraj Mandal, 1st-year B.Tech CSE at NIT Durgapur (8.96 SGPA Sem 1). " +
  "Skills: C++, DSA in C++, C Programming (CodeAlpha internship), HTML, CSS, JavaScript, Python, basic AI/ML (Linear Regression, Random Forest). " +
  "Completed: Bike Sharing Demand Prediction (EPOCH 2026), Civic Voice frontend, browser Pac-Man game. " +
  "Participated in Internal SIH 2026 and Journo Detective. " +
  "Goals: ICPC, CodeChef/Codeforces, Goldman Sachs placement, GATE CSE / M.Tech. " +
  "Flag competitions that require paid registration to personal UPIs, unrealistic guaranteed prizes, or skills far beyond 1st-year CSE as Skip/Caution.";

const DEFAULT_SETTINGS = {
  botName: "Jarvis",
  voiceMode: true,
  defaultChatLimit: 15,
  stealthKeyword: "all clear",
  skills: DEFAULT_SKILLS,
};

const TONE_PROFILES = {
  formal_english: "Polite, crisp, formal English. No slang, no emojis unless requested.",
  formal_hinglish:
    "Respectful formal Hinglish (e.g., 'aap', 'ji', 'shukriya') for a past teacher, elder, or caring mentor. Warm but respectful.",
  friendly_hinglish:
    "Casual friendly Hinglish mixed with light English words. Natural tone for college friends.",
};

let selectedFile = null;
let currentFilter = "all";
let pendingAlert = null;
let secretQueue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
let jarvisState = "idle";

// === SETTINGS HELPERS ===
function getSettings() {
  return {
    ...DEFAULT_SETTINGS,
    ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"),
  };
}

function saveSettings(updated) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
}

function loadSettingsIntoUI() {
  const s = getSettings();
  apiKeyInput.value = localStorage.getItem("gemini_api_key") || "";
  stealthKeywordInput.value = s.stealthKeyword;
  defaultLimitInput.value = s.defaultChatLimit;
  skillsInput.value = s.skills;
}
loadSettingsIntoUI();

saveSettingsBtn.addEventListener("click", () => {
  localStorage.setItem("gemini_api_key", apiKeyInput.value.trim());
  const s = getSettings();
  s.stealthKeyword = (stealthKeywordInput.value.trim() || "all clear").toLowerCase();
  s.defaultChatLimit = Math.max(1, Number(defaultLimitInput.value) || 15);
  s.skills = skillsInput.value.trim() || DEFAULT_SKILLS;
  saveSettings(s);
  settingsStatus.textContent = "Settings, keyword, limit & skill profile saved locally.";
  setTimeout(() => (settingsStatus.textContent = ""), 2500);
});

// === NAVIGATION ===
menuToggle.addEventListener("click", () => {
  if (window.innerWidth <= 720) {
    sidebar.classList.toggle("mobile-open");
  } else {
    sidebar.classList.toggle("collapsed");
  }
});

navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const viewName = btn.dataset.view;
    navBtns.forEach((b) => b.classList.remove("active"));
    views.forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`view-${viewName}`).classList.add("active");
    pageTitle.textContent = btn.innerText.trim();
    sidebar.classList.remove("mobile-open");
    if (viewName === "history") renderHistory();
    if (viewName === "contacts") renderContacts();
  });
});

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderHistory();
  });
});

mediaInput.addEventListener("change", () => {
  selectedFile = mediaInput.files[0] || null;
  fileName.textContent = selectedFile ? selectedFile.name : "No file selected";
});

// === PER-CONTACT MEMORY & STORAGE ===
function loadMemory() {
  return JSON.parse(localStorage.getItem(MEMORY_KEY) || "{}");
}

function saveMemory(mem) {
  localStorage.setItem(MEMORY_KEY, JSON.stringify(mem));
}

function getStorageBytes() {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    const v = localStorage.getItem(k) || "";
    total += (k.length + v.length) * 2;
  }
  return total;
}

function recordContactHighlight(contactName, summary, exactDateTime = new Date().toLocaleString("en-IN"), tone = "auto") {
  const name = (contactName || "General").trim();
  const mem = loadMemory();
  const s = getSettings();

  if (!mem[name]) {
    mem[name] = { name, tone, limit: s.defaultChatLimit, lastContacted: Date.now(), entries: [] };
  }
  mem[name].lastContacted = Date.now();
  if (tone !== "auto") mem[name].tone = tone;
  mem[name].entries.unshift({
    exactDate: exactDateTime,
    text: `[WhatsApp Date: ${exactDateTime}]\n${summary.slice(0, 600)}`,
  });

  const limit = mem[name].limit;
  if (typeof limit === "number" && limit > 0) {
    mem[name].entries = mem[name].entries.slice(0, limit);
  }
  saveMemory(mem);
  checkStorageAndPromptCleanup(false);
}

function getContextForPerson(contactName) {
  const mem = loadMemory();
  const profile = mem[(contactName || "").trim()];
  if (!profile || !profile.entries.length) {
    return "No previous chat history stored for this contact.";
  }
  const recent = profile.entries.slice(0, 3).map((e) => e.text).join("\n");
  return `Saved Tone: ${profile.tone}\nPrevious Highlights:\n${recent}`;
}

function setPersonLimit(personName, limitValue) {
  const name = personName.trim();
  const mem = loadMemory();
  if (!mem[name]) {
    mem[name] = { name, tone: "auto", limit: limitValue, lastContacted: Date.now(), entries: [] };
  } else {
    mem[name].limit = limitValue;
  }
  saveMemory(mem);
}

function checkStorageAndPromptCleanup(forceCheck = false) {
  const used = getStorageBytes();
  if (!forceCheck && used < STORAGE_LIMIT_BYTES) return;

  const mem = loadMemory();
  const sorted = Object.values(mem).sort((a, b) => a.lastContacted - b.lastContacted);
  if (!sorted.length) {
    if (forceCheck) alert("No contact data stored yet.");
    return;
  }

  const oldest = sorted[0];
  const usedKB = (used / 1024).toFixed(1);
  const preview = oldest.entries.map((e) => `- (${e.exactDate}): ${e.text.slice(0, 70)}...`).join("\n");
  const msg =
    `Storage used: ${usedKB} KB\n\n` +
    `Rarely contacted chat: "${oldest.name}"\n` +
    `Last contacted: ${new Date(oldest.lastContacted).toLocaleDateString()}\n` +
    `Entries to be deleted (${oldest.entries.length}):\n${preview}\n\n` +
    `Delete this contact's saved data?`;

  speak(`Storage check: you rarely contact ${oldest.name}. Should I delete ${oldest.entries.length} saved notes?`);
  if (confirm(msg)) {
    delete mem[oldest.name];
    saveMemory(mem);
    speak(`Deleted saved data for ${oldest.name}.`);
    renderContacts();
  } else {
    speak(`Kept ${oldest.name}'s data safe.`);
  }
}

function confirmBeforeAction(actionDescription, onConfirm) {
  speak(`Before I proceed: ${actionDescription}. Should I confirm?`, () => {
    if (confirm(`Confidential Confirmation Required:\n\n${actionDescription}\n\nProceed?`)) {
      onConfirm();
    } else {
      speak("Cancelled. No action taken.");
    }
  });
}

cleanupStorageBtn.addEventListener("click", () => checkStorageAndPromptCleanup(true));

// === GEMINI FAST API ===
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function callGeminiFast(parts, maxTokens = 250) {
  const apiKey = localStorage.getItem("gemini_api_key");
  if (!apiKey) throw new Error("Save your Gemini API key in Settings & Skills first.");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
        },
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "API request failed");
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

analyzeBtn.addEventListener("click", async () => {
  const text = chatInput.value.trim();
  if (!text && !selectedFile) {
    alert("Paste chat text or attach a voice note / photo / video first.");
    return;
  }

  const contactName = contactNameInput.value.trim() || chatType.value;
  const s = getSettings();
  const exactDate = new Date().toLocaleString("en-IN");

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Analyzing...";
  resultCard.classList.remove("hidden");
  resultBadge.textContent = "Processing...";
  resultOutput.textContent = "Filtering noise...";

  try {
    const prompt = `Triage this WhatsApp content concisely. Skills: ${s.skills}. Mode: ${chatType.value}. Contact: ${contactName}.
Reply ONLY with:
1. Priority: URGENT / IMPORTANT / COMPETITION / NOISE
2. Highlights: 2-3 short bullets (skip jokes/emojis)
3. Deadline/Action: (omit if none)
4. Reply Needed?: Yes/No + 1-line reply
5. If Competition: Skill Match (Strong/Partial/Skip — realistic or not) & Scam Check (Legit/Caution/Fake).`;

    const parts = [{ text: prompt }];
    if (text) parts.push({ text: `\nContent:\n${text}` });
    if (selectedFile) {
      const base64Data = await fileToBase64(selectedFile);
      parts.push({
        inline_data: {
          mime_type: selectedFile.type || "application/octet-stream",
          data: base64Data,
        },
      });
    }

    const summary = await callGeminiFast(parts, 250);
    resultOutput.textContent = `[WhatsApp Date: ${exactDate}]\n${summary}`;

    const lower = summary.toLowerCase();
    let tag = "general";
    if (lower.includes("competition") || lower.includes("skill match")) {
      tag = "competition";
      resultBadge.textContent = "Competition Checked";
    } else if (lower.includes("urgent")) {
      tag = "urgent";
      resultBadge.textContent = "Immediate Attention";
    } else {
      resultBadge.textContent = "Brief Ready";
    }

    saveToHistory(`${contactName}${selectedFile ? " • " + selectedFile.name : ""}`, tag, summary, exactDate);
    recordContactHighlight(contactName, summary, exactDate);
  } catch (err) {
    resultBadge.textContent = "Error";
    resultOutput.textContent = `Error: ${err.message}`;
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Run Smart Triage";
  }
});

copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(resultOutput.textContent);
  copyBtn.textContent = "Copied!";
  setTimeout(() => (copyBtn.textContent = "Copy"), 1500);
});

// === HISTORY & EXPORT FOR GEMINI ===
function saveToHistory(source, tag, summary, exactDate) {
  const items = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  items.unshift({ source, tag, summary, date: exactDate });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 60)));
}

function getFilteredHistory() {
  const items = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  return currentFilter === "all" ? items : items.filter((i) => i.tag === currentFilter);
}

function buildExportMarkdown() {
  const items = getFilteredHistory();
  if (!items.length) return "";
  return (
    `# Jarvis Important WhatsApp Briefs\nExported: ${new Date().toLocaleString("en-IN")}\n\n` +
    items
      .map((i) => `## ${i.source} (${i.tag.toUpperCase()})\n- **WhatsApp Date:** ${i.date}\n\n${i.summary}\n`)
      .join("\n---\n\n")
  );
}

copyAllGeminiBtn.addEventListener("click", async () => {
  const md = buildExportMarkdown();
  if (!md) {
    alert("No briefs to copy yet.");
    return;
  }
  await navigator.clipboard.writeText(md);
  copyAllGeminiBtn.textContent = "Copied!";
  setTimeout(() => (copyAllGeminiBtn.textContent = "Copy All for Gemini"), 1500);
});

exportMdBtn.addEventListener("click", () => {
  const md = buildExportMarkdown();
  if (!md) {
    alert("No briefs to export yet.");
    return;
  }
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Jarvis_Important_Briefs.md";
  a.click();
  URL.revokeObjectURL(url);
});

function renderHistory() {
  const filtered = getFilteredHistory();
  if (!filtered.length) {
    historyList.innerHTML = `<div class="card"><p class="muted">No saved briefs in this category yet.</p></div>`;
    return;
  }
  historyList.innerHTML = filtered
    .map(
      (i) => `
      <div class="card">
        <div class="history-item-meta">${i.source} • WhatsApp Date: ${i.date}</div>
        <div class="result-body">${i.summary}</div>
      </div>`
    )
    .join("");
}

clearHistoryBtn.addEventListener("click", () => {
  if (confirm("Delete all saved briefs from History?")) {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  }
});

function renderContacts() {
  const usedKB = (getStorageBytes() / 1024).toFixed(1);
  storageUsageText.textContent = `Total Local Storage: ${usedKB} KB`;
  const mem = loadMemory();
  const list = Object.values(mem).sort((a, b) => b.lastContacted - a.lastContacted);
  if (!list.length) {
    contactsList.innerHTML = `<div class="card"><p class="muted">No contact memory saved yet. Enter a name in Smart Triage to start tracking.</p></div>`;
    return;
  }
  contactsList.innerHTML = list
    .map(
      (c) => `
      <div class="card">
        <div class="result-header">
          <strong>${c.name}</strong>
          <span class="badge">Limit: ${c.limit}</span>
        </div>
        <div class="history-item-meta">Tone: ${c.tone} • Last active: ${new Date(c.lastContacted).toLocaleString("en-IN")} • Saved: ${c.entries.length}</div>
        <div class="result-body">${c.entries[0]?.text || "No entries"}</div>
      </div>`
    )
    .join("");
}

// === JARVIS VOICE, STEALTH, REPLY & VOICE SETTINGS ===
function speak(text, onEnd) {
  const s = getSettings();
  jarvisStatus.textContent = `Jarvis: "${text}"`;
  if (!s.voiceMode) {
    if (onEnd) onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1.05;
  utter.pitch = 0.95;
  utter.onend = () => { if (onEnd) onEnd(); };
  window.speechSynthesis.speak(utter);
}

function listenOnce(onResult) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    const typed = prompt("Mic unavailable in this browser. Type your reply:");
    if (typed) onResult(typed.toLowerCase());
    return;
  }
  const rec = new SpeechRec();
  rec.lang = "en-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  jarvisStatus.textContent = "Listening...";
  rec.onresult = (e) => {
    const transcript = e.results[0][0].transcript.toLowerCase().trim();
    jarvisStatus.textContent = `You said: "${transcript}"`;
    onResult(transcript);
  };
  rec.onerror = () => {
    jarvisStatus.textContent = "Didn't catch that. Tap Ask / Catch Up to retry.";
  };
  rec.start();
}

function saveQueue() {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(secretQueue));
}

function triggerJarvisAlert(summary, isUrgentDeadline = true) {
  pendingAlert = { summary, isUrgentDeadline, time: new Date().toLocaleTimeString("en-IN") };
  jarvisState = "awaiting_choice";
  speak("Sir, there is something important that needs your attention.", () => {
    listenOnce(handleJarvisReply);
  });
}

function handleJarvisReply(reply) {
  const keyword = getSettings().stealthKeyword.toLowerCase();

  if (reply.includes(keyword)) {
    if (pendingAlert) {
      secretQueue.unshift(pendingAlert);
      saveQueue();
      pendingAlert = null;
    }
    jarvisState = "idle";
    speak("Everything looks fine, all systems are normal.");
    return;
  }

  if (
    jarvisState === "awaiting_choice" &&
    (reply.includes("say") || reply.includes("read") || reply.includes("tell") || reply.includes("go ahead") || reply.includes("now"))
  ) {
    const msg = pendingAlert ? pendingAlert.summary : "No pending messages.";
    pendingAlert = null;
    jarvisState = "idle";
    speak(msg);
    return;
  }

  if (
    jarvisState === "awaiting_choice" &&
    (reply.includes("wait") || reply.includes("later") || reply.includes("hold") || reply.includes("busy"))
  ) {
    jarvisState = "awaiting_time";
    const note = pendingAlert?.isUrgentDeadline
      ? "If you delay, the deadline may be missed. When should I remind you?"
      : "It can be neglected for a bit. When should I remind you?";
    speak(note, () => listenOnce(handleJarvisReply));
    return;
  }

  if (jarvisState === "awaiting_time") {
    const match = reply.match(/(\d+)/);
    const mins = match ? parseInt(match[1], 10) : 5;
    const saved = pendingAlert;
    pendingAlert = null;
    jarvisState = "idle";
    speak(`Okay, I will remind you in ${mins} minutes.`);
    setTimeout(() => {
      if (saved) triggerJarvisAlert(saved.summary, saved.isUrgentDeadline);
    }, mins * 60 * 1000);
    return;
  }

  if (reply.includes("what") || reply.includes("message") || reply.includes("brief") || reply.includes("hear")) {
    if (!secretQueue.length) {
      speak("You have no hidden or delayed messages right now.");
      return;
    }
    const next = secretQueue.shift();
    saveQueue();
    speak(`Message from ${next.time}. ${next.summary}`);
    return;
  }

  if (pendingAlert) {
    secretQueue.unshift(pendingAlert);
    saveQueue();
    pendingAlert = null;
  }
  jarvisState = "idle";
  speak("Holding it quietly for you.");
}

async function draftSmartReply(spokenIdea, personName, toneChoice = "auto", emojiChoice = "auto") {
  const pastContext = getContextForPerson(personName);
  const prompt = `Draft a WhatsApp reply from what I spoke: "${spokenIdea}".
Person/Group: ${personName || "unknown"}
Past context: ${pastContext}
Tone preference: ${TONE_PROFILES[toneChoice] || toneChoice}
Emoji preference: ${emojiChoice}

Rules:
- If tone or emoji choice is unclear and tone is "auto", reply ONLY with: CLARIFY: Should I write this in formal English, formal Hinglish, or casual Hinglish—and should I add any emojis?
- Otherwise, reply ONLY with the exact ready-to-send message text.`;

  try {
    const replyText = await callGeminiFast([{ text: prompt }], 120);
    if (replyText.startsWith("CLARIFY:")) {
      const q = replyText.replace("CLARIFY:", "").trim();
      speak(q, () => listenOnce((ans) => draftSmartReply(spokenIdea, personName, ans, ans)));
      return;
    }

    resultCard.classList.remove("hidden");
    resultBadge.textContent = "Reply Drafted";
    resultOutput.textContent = replyText;

    speak(`Draft ready: ${replyText}. Should I send it, or react with a thumbs up, heart, or smiling face?`, () => {
      listenOnce((confirmText) => {
        if (confirmText.includes("thumbs up")) {
          navigator.clipboard.writeText("👍");
          speak("Thumbs up copied and ready to send.");
        } else if (confirmText.includes("heart")) {
          navigator.clipboard.writeText("❤️");
          speak("Heart reaction copied and ready to send.");
        } else if (confirmText.includes("smil")) {
          navigator.clipboard.writeText("😊");
          speak("Smiling face copied and ready to send.");
        } else if (confirmText.includes("send") || confirmText.includes("yes")) {
          confirmBeforeAction(`Copy reply for ${personName}: "${replyText}"`, () => {
            navigator.clipboard.writeText(replyText);
            recordContactHighlight(personName, `Sent reply: ${replyText}`);
            speak("Confirmed and copied for sending.");
          });
        } else {
          speak("Saved as draft.");
        }
      });
    });
  } catch (err) {
    speak(`Error drafting reply: ${err.message}`);
  }
}

async function handleVoiceSettingCommand(spokenText) {
  const prompt = `Convert this voice command into JSON ONLY (no markdown):
Command: "${spokenText}"

Supported actions:
1. {"action":"set_stealth_keyword","value":"new phrase"}
2. {"action":"set_voice_mode","value":true/false}
3. {"action":"set_person_limit","person":"name","limit":number_or_unlimited}
4. {"action":"set_default_limit","limit":number}
5. {"action":"set_skills","value":"updated skills"}
6. {"action":"get_settings"}
7. {"action":"clarify","question":"short question"}`;

  try {
    const raw = await callGeminiFast([{ text: prompt }], 120);
    const cmd = JSON.parse(raw.replace(/```json|```/g, "").trim());
    const s = getSettings();

    switch (cmd.action) {
      case "set_stealth_keyword":
        s.stealthKeyword = String(cmd.value).toLowerCase().trim();
        saveSettings(s);
        loadSettingsIntoUI();
        speak(`Stealth keyword updated to ${s.stealthKeyword}.`);
        break;
      case "set_voice_mode":
        s.voiceMode = Boolean(cmd.value);
        saveSettings(s);
        speak(`Voice mode is now ${s.voiceMode ? "on" : "off"}.`);
        break;
      case "set_person_limit": {
        const val = cmd.limit === "unlimited" ? "unlimited" : Number(cmd.limit) || 15;
        setPersonLimit(cmd.person, val);
        speak(`Data limit for ${cmd.person} set to ${val}.`);
        renderContacts();
        break;
      }
      case "set_default_limit":
        s.defaultChatLimit = Number(cmd.limit) || 15;
        saveSettings(s);
        loadSettingsIntoUI();
        speak(`Default limit set to ${s.defaultChatLimit} highlights.`);
        break;
      case "set_skills":
        s.skills = String(cmd.value);
        saveSettings(s);
        loadSettingsIntoUI();
        speak("Skill profile updated.");
        break;
      case "get_settings":
        speak(
          `Voice mode is ${s.voiceMode ? "on" : "off"}. Stealth keyword is ${s.stealthKeyword}. Default limit is ${s.defaultChatLimit}.`
        );
        break;
      default:
        speak(cmd.question || "Which setting would you like to change?", () => {
          listenOnce(handleVoiceSettingCommand);
        });
    }
  } catch (err) {
    speak("I couldn't apply that setting. Please repeat clearly.");
  }
}

jarvisTestBtn.addEventListener("click", () => {
  triggerJarvisAlert("CSE lab submission deadline is today at 5 PM sharp. Signed printout required.", true);
});
jarvisListenBtn.addEventListener("click", () => listenOnce(handleJarvisReply));
jarvisReplyBtn.addEventListener("click", () => {
  const person = contactNameInput.value.trim() || chatType.value;
  speak(`What would you like to reply to ${person}?`, () => {
    listenOnce((spoken) => draftSmartReply(spoken, person, "auto", "auto"));
  });
});
jarvisCommandBtn.addEventListener("click", () => {
  speak("What setting should I change?", () => listenOnce(handleVoiceSettingCommand));
});