const elements = Object.fromEntries([...document.querySelectorAll("[id]")].map((el) => [el.id, el]));
const micIcon = elements["record-button"].firstElementChild;
const welcome = elements["message-list"].firstElementChild;
const tabButtons = [...document.querySelectorAll("[data-tab]")];
const panels = Object.fromEntries(
  ["chat", "import", "campaign"].map((tab) => [tab, document.getElementById(`panel-${tab}`)]),
);
const moneyFormat = new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" });
let state = null;
let sessionId = "";
let busy = false;
let importDirty = false;
let campaignDirty = false;
let cameraStream = null;
let recorder = null;
let recordedParts = [];
let recordingTimer = null;
let recordingStartedAt = 0;
let discardRecording = false;
let micBusy = false;
let cameraRequest = 0;
function setMicBusy(value) {
  micBusy = value;
  document.querySelector(".send-button").disabled = value;
  elements["chat-reset"].disabled = value;
  render();
}
function stopMedia() {
  discardRecording = true;
  stopRecordingTracks();
  ++cameraRequest;
  if (cameraStream) toggleCamera();
  elements["camera-panel"].hidden = true;
  elements["camera-toggle"].setAttribute("aria-expanded", "false");
  elements["recording-consent"].hidden = true;
}

let noticeTimer;
function announce(message) {
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => elements["app-status"].replaceChildren(), 6500);
  elements["app-status"].textContent = message;
  elements["edit-error"].textContent = elements["edit-dialog"].open ? message : "";
}

function formatMoney(sen) {
  return sen == null ? "Price not set" : moneyFormat.format(sen / 100);
}

function parseMoney(input) {
  const value = input
    .trim()
    .replace(/^RM\s*/i, "")
    .replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [ringgit, sen = ""] = value.split(".");
  return Number(ringgit) * 100 + Number(sen.padEnd(2, "0"));
}

function setBusy(value) {
  busy = value;
  for (const panel of Object.values(panels)) panel.inert = busy;
  elements["edit-save"].disabled = busy;
  render();
}

async function requestState() {
  const headers = sessionId ? { "X-Session": sessionId } : {};
  const response = await fetch("/state", { headers, cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Could not load the seller workspace.");
  if (!body.sessionId) throw new Error("The session could not be started. Refresh to start again.");
  sessionId = body.sessionId;
  state = body;
  return body;
}

async function sendAction(action, fields = {}) {
  if (busy || !state) return false;
  announce(action === "turn" && fields.online ? "Checking your message and preparing the draft…" : "");
  setBusy(true);
  try {
    const catalogueAction = state.catalogueEnabled && ["loadCampaign", "editCampaign", "approveCampaign", "exportCampaign", "preparePublish", "prepareWithdrawal", "confirmCatalogue"].includes(action);
    const auth = catalogueAction ? { Authorization: "Bearer " + elements["catalogue-token"].value.trim() } : {};
    const response = await fetch("/action", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Session": sessionId, ...auth },
      body: JSON.stringify({ action, ...fields }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 409) await requestState();
    if (!response.ok) throw new Error(body.error || "That action could not be completed.");
    if (state.campaign?.revision !== body.campaign?.revision) campaignDirty = false;
    if (state.import.revision !== body.import.revision) importDirty = false;
    state = body;
    announce("");
    return true;
  } catch (error) {
    if (action === "turn") addMessage(error.message || "I couldn't process that message.", "assistant");
    announce(error.message || "That action could not be completed.");
    return false;
  } finally {
    setBusy(false);
  }
}

function addMessage(text, role, detail = "") {
  const article = document.createElement("article");
  article.className = `message ${role === "seller" ? "user-message" : "assistant-message"}`;
  if (role !== "seller") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "w";
    article.append(avatar);
  }
  const body = document.createElement("div");
  body.className = "message-body";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  body.append(paragraph);
  if (detail) {
    const note = document.createElement("p");
    note.className = "message-detail";
    note.textContent = detail;
    body.append(note);
  }
  article.append(body);
  elements["message-list"].append(article);
  elements["message-list"].scrollTop = elements["message-list"].scrollHeight;
}

function renderOptions() {
  const chat = state.chat || {};
  const options = Array.isArray(chat.options) ? chat.options : [];
  const hasDraft = options.length > 0;
  elements["catalogue-controls"].hidden = !state.catalogueEnabled;
  const blocked = busy || micBusy || chat.pendingEdit || Boolean(elements["chat-input"].value.trim());
  elements["prepare-publish"].disabled = blocked || !chat.reviewed;
  elements["prepare-withdraw"].disabled = blocked;
  elements["catalogue-card"].textContent = state.card?.text ?? "";
  elements["catalogue-confirm"].hidden = !state.card?.key;
  elements["catalogue-confirm"].disabled = blocked;
  elements["catalogue-confirm"].textContent = state.card?.action === "publish" ? "Publish this listing" : "Withdraw this listing";
  elements["review-empty"].hidden = hasDraft;
  elements["review-content"].hidden = !hasDraft;
  elements["draft-status"].textContent = hasDraft
    ? chat.reviewed
      ? "Confirmed"
      : "Needs your review"
    : "No draft yet";
  if (!hasDraft) return;

  elements["product-name"].textContent =
    options.length > 1 ? `${options.length} listing options` : options[0].name;
  elements["option-list"].replaceChildren();
  for (const [index, option] of options.entries()) {
    const row = document.createElement("div");
    row.className = "option-row";
    const label = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = option.name || options[0].name || "Product";
    const quantity = document.createElement("small");
    const details = [];
    if (index === chat.activeIndex && options.length > 1) details.push("Current item");
    if (option.unit === "portion")
      details.push(option.weightGrams ? `per ${option.weightGrams} g` : "Weight needed");
    else {
      if (option.unit) details.push(`per ${option.unit}`);
      if (option.weightGrams) details.push(`${option.weightGrams} g`);
    }
    if (option.quantity != null)
      details.push(
        `${option.approximate ? "about " : ""}${option.quantity} ${option.quantity === 1 ? "piece" : "pieces"}`,
      );
    else if (option.weightGrams) details.push("count unspecified");
    if (!option.unit && option.weightGrams) details.push("How is it sold?");
    else if (!option.unit || (option.unit !== "portion" && option.quantity == null && !option.weightGrams))
      details.push("Portion needs clarification");
    quantity.textContent = details.join(" · ");
    label.append(name, quantity);
    const price = document.createElement("span");
    price.className = "option-price";
    price.textContent = formatMoney(option.priceSen);
    row.append(label, price);
    elements["option-list"].append(row);
  }
  elements["review-confirm"].disabled =
    busy || !chat.ready || chat.pendingEdit || chat.reviewed || !!elements["chat-input"].value.trim() || micBusy;
  elements["review-confirm"].textContent = chat.reviewed ? "Listing confirmed" : "Confirm exact listing";
  elements["review-hint"].textContent = chat.pendingEdit ? chat.question : !chat.ready
    ? "Answer the follow-up or edit the missing details before confirming."
    : elements["chat-input"].value.trim()
      ? "Send or clear your message before confirming."
      : chat.reviewed
        ? "This exact draft has been confirmed in this session."
        : "Check each price, unit, weight and count before confirming.";
}

function renderImport() {
  const data = state.import || {};
  elements["source-url"].textContent = data.sourceUrl || "ahbakes.example/products/matcha-cookies";
  elements["source-evidence"].textContent = data.evidence || "“Matcha cookies, box of 10 · RM30”";
  const pending = data.proposedSen !== null;
  const offer = formatMoney(data.proposedSen);
  elements["buyer-price"].textContent =
    state.buyerPriceSen == null ? "Hidden" : formatMoney(state.buyerPriceSen);
  elements["current-price"].textContent = formatMoney(data.priceSen);
  elements["proposed-price"].textContent = pending ? offer : "None";
  if (!importDirty) elements["import-price"].value = ((data.proposedSen ?? data.priceSen) / 100).toFixed(2);
  elements["import-price"].disabled = !pending;
  elements["import-save"].hidden = !importDirty;
  elements["import-confirm"].disabled = busy || importDirty || !pending || !data.challenge;
  elements["import-confirm"].textContent = pending ? "Confirm " + offer + " / box" : "Review closed";
  elements["import-reject"].disabled = busy || !pending;
  elements["import-hint"].textContent = importDirty
    ? "Apply your edit before confirming."
    : pending
      ? "Confirming replaces the price in this session and resets the campaign."
      : "This proposal is closed.";
  elements["import-withdraw"].hidden = pending || !data.published;
  elements["import-restart"].hidden = pending;
  elements["import-result-title"].textContent =
    state.buyerPriceSen == null
      ? "Hidden from buyers."
      : `Buyer view shows ${formatMoney(state.buyerPriceSen)} per box of 10.`;
  elements["import-result-copy"].textContent = pending
    ? " Your proposed change stays private."
    : data.published
      ? " Withdrawing will remove the campaign draft."
      : " Restart to try again.";
  document.querySelector(".change-tag").textContent = pending ? "Pending" : data.status;
}

function renderCampaign() {
  const data = state.campaign;
  elements["campaign-load"].hidden = !state.catalogueEnabled;
  elements["campaign-load"].disabled = busy || campaignDirty;
  elements["campaign-title"].textContent = state.catalogueEnabled
    ? state.campaignTitle ?? "Connected catalogue" : "Matcha cookies · Box of 10";
  const available = Boolean(data);
  elements["campaign-caption"].disabled = !available || busy;
  elements["campaign-script"].disabled = !available || busy;
  elements["campaign-save"].disabled = !available || busy || !campaignDirty;
  elements["campaign-approve"].disabled = !available || busy || campaignDirty || data.approved;
  elements["campaign-export"].disabled = !available || busy || campaignDirty || !data.approved;
  elements["campaign-status"].textContent = !available
    ? "No draft yet"
    : data.approved
      ? "Approved for export"
      : "Needs review";
  elements["campaign-hint"].textContent = !available
    ? state.catalogueEnabled ? "Enter your seller token under Chat, then load the published listing." : "This product is hidden. Restart the sample under Link import."
    : campaignDirty
      ? "Save your edits before approving the exact draft."
      : data.approved
        ? "Approved in this session. Export saves a draft for posting."
        : "Save any edits, then approve the exact copy and image selection.";
  for (const input of document.querySelectorAll(".image-choices input")) {
    input.disabled = !available;
    if (!campaignDirty) input.checked = data?.imageIds.includes(input.value) ?? false;
  }
  if (!campaignDirty) {
    elements["campaign-caption"].value = data?.caption ?? "";
    elements["campaign-script"].value = data?.script ?? "";
  }
  elements["preview-caption"].textContent =
    elements["campaign-caption"].value || "Campaign caption will appear here.";
  elements["preview-script"].textContent =
    elements["campaign-script"].value || "Short video script will appear here.";
  const selectedImages = [...document.querySelectorAll(".image-choices input:checked")].map(
    (input) => input.value,
  );
  elements["social-image"].dataset.images = selectedImages.join(",");
  const label = selectedImages.length
    ? selectedImages.map((id) => (id === "pack" ? "Pack photo" : "Baked cookies")).join(" · ")
    : "Choose an image for your draft";
  elements["social-image"].lastElementChild.textContent = label;
}

function render() {
  if (!state) return;
  renderOptions();
  renderImport();
  renderCampaign();
  const providerReady = Boolean(state.provider);
  elements["record-button"].disabled = !providerReady || (micBusy && recorder?.state !== "recording");
  elements["online-toggle"].disabled = busy || !providerReady;
  elements["provider-note"].textContent = providerReady
    ? "OpenAI assist sends your message, draft, current item and follow-up question. Voice sends audio even in offline mode. Both can incur charges. Keep private customer details out of messages."
    : "Offline examples only. OpenAI chat and voice are unavailable.";
}

function activateTab(name) {
  if (name !== "chat") stopMedia();
  for (const button of tabButtons) {
    const selected = button.dataset.tab === name;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  for (const [tab, panel] of Object.entries(panels)) panel.hidden = tab !== name;
}

function amountInput(value, label) {
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.setAttribute("aria-label", label);
  input.value = value == null ? "" : (value / 100).toFixed(2);
  return input;
}

function openOptionEditor() {
  const options = state?.chat?.options || [];
  if (!options.length) return;
  elements["edit-error"].textContent = "";
  elements["edit-fields"].replaceChildren();
  options.forEach((option, index) => {
    const group = document.createElement("div");
    group.className = "edit-option";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Product / option name";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 120;
    nameInput.value = option.name || "";
    nameLabel.append(nameInput);
    nameLabel.classList.add("edit-name");
    const unitLabel = document.createElement("label");
    unitLabel.textContent = "Unit";
    const unitInput = document.createElement("input");
    unitInput.type = "text";
    unitInput.maxLength = 40;
    unitInput.value = option.unit || "";
    unitLabel.append(unitInput);
    const quantityLabel = document.createElement("label");
    quantityLabel.textContent = "Quantity per unit";
    const quantityInput = document.createElement("input");
    quantityInput.type = "number";
    quantityInput.min = "1";
    quantityInput.max = "1000000";
    quantityInput.step = "1";
    quantityInput.value = String(option.quantity ?? "");
    quantityLabel.append(quantityInput);
    const priceLabel = document.createElement("label");
    priceLabel.textContent = "Price (RM)";
    const priceInput = amountInput(option.priceSen, `Price for option ${index + 1}`);
    priceLabel.append(priceInput);
    const weightLabel = document.createElement("label");
    weightLabel.textContent = "Weight per unit (g)";
    const weight = quantityInput.cloneNode();
    weight.value = option.weightGrams ?? "";
    weightLabel.append(weight);
    const estimateLabel = document.createElement("label");
    estimateLabel.className = "estimate";
    const estimate = document.createElement("input");
    estimate.type = "checkbox";
    estimate.checked = !!option.approximate;
    estimateLabel.append(estimate, "Piece count is approximate");
    group.append(nameLabel, unitLabel, quantityLabel, priceLabel, weightLabel, estimateLabel);
    group.dataset.index = String(index);
    elements["edit-fields"].append(group);
  });
  elements["edit-dialog"].showModal();
}

function readEditedOptions() {
  const groups = [...elements["edit-fields"].children];
  const options = groups.map((group, index) => {
    const inputs = [...group.querySelectorAll("input")];
    const name = inputs[0].value.trim();
    const unit = inputs[1].value.trim() || null;
    const quantity = inputs[2].value ? Number(inputs[2].value) : null;
    const priceSen = inputs[3].value ? parseMoney(inputs[3].value) : null;
    const weightGrams = inputs[4].value ? Number(inputs[4].value) : null;
    if (!name || (inputs[3].value && priceSen == null) || !inputs.every((input) => input.validity.valid)) {
      throw new Error(`Check the name and numbers for option ${index + 1}.`);
    }
    return {
      name,
      unit,
      quantity,
      priceSen,
      ...(weightGrams && { weightGrams }),
      ...(quantity && inputs[5].checked && { approximate: true }),
    };
  });
  return options;
}

async function requestTranscript(blob) {
  if (!sessionId) throw new Error("The session is missing. Refresh to start again.");
  const response = await fetch("/transcribe", {
    method: "POST",
    headers: { "Content-Type": blob.type || "application/octet-stream", "X-Session": sessionId },
    body: blob,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(body.error || "Voice transcription failed. You can type the message instead.");
  if (typeof body.text !== "string" || !body.text.trim())
    throw new Error("No speech was detected. Try again or type your message.");
  if (discardRecording) return;
  elements["chat-input"].value = [elements["chat-input"].value, body.text].filter(Boolean).join(" ");
  elements["chat-input"].focus();
  announce("Transcript added to the composer. Review it before sending.");
}

function stopRecordingTracks() {
  if (recorder && recorder.state !== "inactive") recorder.stop();
}

async function beginRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    elements["record-status"].textContent =
      "Voice recording is not supported here. Type your message instead.";
    return;
  }
  elements["recording-consent"].hidden = true;
  if (micBusy || !state?.provider) return;
  setMicBusy(true);
  discardRecording = false;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (discardRecording) {
      stream.getTracks().forEach((t) => t.stop());
      setMicBusy(false);
      return;
    }
    recordedParts = [];
    discardRecording = false;
    recorder = new MediaRecorder(stream);
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) recordedParts.push(event.data);
    });
    recorder.addEventListener(
      "stop",
      async () => {
        for (const track of stream.getTracks()) track.stop();
        clearInterval(recordingTimer);
        elements["recording-consent"].hidden = true;
        elements["record-status"].classList.remove("recording");
        render();
        elements["record-button"].replaceChildren(micIcon);
        elements["record-button"].setAttribute("aria-label", "Record a voice note");
        elements["record-button"].title = "Record a voice note";
        if (discardRecording) {
          setMicBusy(false);
          recordedParts = [];
          elements["record-status"].textContent = "Recording discarded.";
          return;
        }
        const blob = new Blob(recordedParts, { type: recorder.mimeType || "audio/webm" });
        recordedParts = [];
        elements["record-status"].textContent = "Transcribing…";
        try {
          await requestTranscript(blob);
          elements["record-status"].textContent = discardRecording
            ? "Transcript discarded."
            : "Transcript ready to edit.";
        } catch (error) {
          elements["record-status"].textContent = error.message;
          announce(error.message);
        } finally {
          setMicBusy(false);
        }
      },
      { once: true },
    );
    recorder.start();
    render();
    recordingStartedAt = Date.now();
    elements["record-button"].textContent = "■";
    elements["record-button"].setAttribute("aria-label", "Stop and transcribe recording");
    elements["record-button"].title = "Stop and transcribe recording";
    elements["record-status"].classList.add("recording");
    const updateTimer = () => {
      const seconds = Math.floor((Date.now() - recordingStartedAt) / 1000);
      elements["record-status"].textContent = `Recording · ${seconds}s of 45s`;
      if (seconds >= 45) stopRecordingTracks();
    };
    updateTimer();
    recordingTimer = setInterval(updateTimer, 500);
    elements["record-cancel"].textContent = "Discard";
    elements["recording-consent"].hidden = false;
    elements["record-confirm"].hidden = true;
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    setMicBusy(false);
    elements["record-status"].textContent =
      error.name === "NotAllowedError"
        ? "Microphone permission was blocked. Type your message instead."
        : "Could not start the microphone. Type your message instead.";
    elements["record-status"].classList.remove("recording");
  }
}

async function toggleCamera() {
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
    cameraStream = null;
    elements["camera-preview"].srcObject = null;
    elements["camera-panel"].dataset.active = "false";
    elements["camera-stop"].hidden = true;
    elements["camera-start"].hidden = false;
    elements["camera-toggle"].setAttribute("aria-expanded", "true");
    announce("Local camera preview stopped.");
    return;
  }
  elements["camera-panel"].hidden = false;
  elements["camera-toggle"].setAttribute("aria-expanded", "true");
  elements["camera-error"].textContent = "";
  if (!navigator.mediaDevices?.getUserMedia) {
    elements["camera-error"].textContent = "Camera preview is not available here.";
    return;
  }
  try {
    const request = ++cameraRequest;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    if (request !== cameraRequest) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    cameraStream = stream;
    elements["camera-preview"].srcObject = cameraStream;
    elements["camera-panel"].dataset.active = "true";
    elements["camera-stop"].hidden = false;
    elements["camera-start"].hidden = true;
    announce("Camera preview is local to this device. No video is uploaded or saved.");
  } catch (error) {
    elements["camera-error"].textContent =
      error.name === "NotAllowedError"
        ? "Camera permission was blocked. You can continue without a preview."
        : "Could not start the camera. You can continue without a preview.";
  }
}

function switchTabWithArrows(event) {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const current = tabButtons.indexOf(event.currentTarget);
  const offset = event.key === "ArrowRight" ? 1 : -1;
  const next = tabButtons[(current + offset + tabButtons.length) % tabButtons.length];
  next.focus();
  activateTab(next.dataset.tab);
}

for (const button of tabButtons) {
  button.addEventListener("click", () => activateTab(button.dataset.tab));
  button.addEventListener("keydown", switchTabWithArrows);
}

document.querySelectorAll("[data-prompt]").forEach((button) =>
  button.addEventListener("click", () => {
    elements["chat-input"].value = button.dataset.prompt;
    if (state) renderOptions();
    elements["chat-input"].focus();
  }),
);

elements["chat-form"].addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = elements["chat-input"].value.trim();
  if (!text || !state || busy || micBusy) return;
  addMessage(text, "seller");
  elements["chat-input"].value = "";
  const success = await sendAction("turn", {
    text,
    revision: state.chat.revision,
    questionId: state.chat.questionId,
    online: elements["online-toggle"].checked,
  });
  if (!success) {
    elements["chat-input"].value = text;
    renderOptions();
  }
  if (success && state.chat.reply) addMessage(state.chat.reply, "assistant");
  elements["chat-input"].focus({ preventScroll: true });
});

elements["chat-reset"].addEventListener("click", async () => {
  if (!state) return;
  const success = await sendAction("reset", { revision: state.chat.revision });
  if (success) {
    elements["chat-input"].value = "";
    elements["message-list"].replaceChildren(welcome);
    announce("Chat reset.");
  }
});

elements["prepare-publish"].onclick = () => sendAction("preparePublish", { revision: state.chat.revision });
elements["prepare-withdraw"].onclick = () => sendAction("prepareWithdrawal", { revision: state.chat.revision });
elements["catalogue-confirm"].onclick = () => sendAction("confirmCatalogue", { revision: state.card.revision, key: state.card.key });
elements["campaign-load"].onclick = () => sendAction("loadCampaign", { revision: 0 });
elements["catalogue-token"].oninput = () => {
  delete state.card;
  delete state.campaignTitle;
  state.campaign = null;
  campaignDirty = false;
  render();
};
elements["review-edit"].addEventListener("click", openOptionEditor);
elements["edit-form"].addEventListener("submit", async (event) => {
  event.preventDefault();
  if (event.submitter?.value === "cancel") return elements["edit-dialog"].close();
  let options;
  try {
    options = readEditedOptions();
  } catch (error) {
    announce(error.message);
    return;
  }
  const success = await sendAction("replace", { options, revision: state.chat.revision });
  if (success) {
    elements["edit-dialog"].close();
    addMessage(state.chat.reply, "assistant");
    announce("Listing edits saved. Review the exact values before confirming.");
  }
});
elements["review-confirm"].addEventListener("click", () =>
  sendAction("review", { revision: state.chat.revision }),
);

elements["record-button"].addEventListener("click", () => {
  if (recorder && recorder.state === "recording") {
    stopRecordingTracks();
    return;
  }
  elements["recording-consent"].hidden = false;
  elements["record-confirm"].hidden = false;
  elements["record-cancel"].textContent = "Cancel";
});
elements["record-confirm"].addEventListener("click", beginRecording);
elements["record-cancel"].addEventListener("click", () => {
  if (recorder && recorder.state === "recording") {
    discardRecording = true;
    stopRecordingTracks();
  }
  elements["recording-consent"].hidden = true;
  elements["record-confirm"].hidden = false;
});
elements["camera-toggle"].addEventListener("click", () => {
  if (elements["camera-panel"].hidden) {
    elements["camera-panel"].hidden = false;
    elements["camera-toggle"].setAttribute("aria-expanded", "true");
  } else {
    ++cameraRequest;
    if (cameraStream) toggleCamera();
    elements["camera-toggle"].setAttribute("aria-expanded", "false");
    elements["camera-panel"].hidden = true;
  }
});
elements["camera-start"].addEventListener("click", toggleCamera);
elements["camera-stop"].addEventListener("click", toggleCamera);

elements["import-price"].addEventListener("input", () => {
  importDirty = true;
  renderImport();
});
elements["import-save"].addEventListener("click", () => {
  const priceSen = parseMoney(elements["import-price"].value);
  if (!priceSen || priceSen > 100000000)
    return announce("Enter a positive price up to RM1 million with at most two decimal places.");
  sendAction("editImport", { priceSen, revision: state.import.revision });
});
elements["import-confirm"].addEventListener("click", () => {
  if (importDirty) return announce("Save the price edit before confirming the import.");
  sendAction("confirmImport", { revision: state.import.revision, challenge: state.import.challenge });
});
elements["import-reject"].addEventListener("click", () =>
  sendAction("rejectImport", { revision: state.import.revision }),
);
elements["import-withdraw"].addEventListener("click", () => {
  if (importDirty) return announce("Save or discard the price edit before withdrawing the buyer listing.");
  sendAction("withdraw", { revision: state.import.revision, challenge: state.import.challenge });
});
elements["import-restart"].addEventListener("click", () =>
  sendAction("restartImport", { revision: state.import.revision }),
);

function markCampaignDirty() {
  const campaign = state?.campaign;
  if (!campaign) return;
  const images = [...document.querySelectorAll(".image-choices input:checked")].map((input) => input.value);
  const originalImages = campaign.imageIds || [];
  campaignDirty =
    elements["campaign-caption"].value !== (campaign.caption || "") ||
    elements["campaign-script"].value !== (campaign.script || "") ||
    images.join("\u0000") !== originalImages.join("\u0000");
  elements["preview-caption"].textContent =
    elements["campaign-caption"].value || "Campaign caption will appear here.";
  elements["preview-script"].textContent =
    elements["campaign-script"].value || "Short video script will appear here.";
  renderCampaign();
}
elements["campaign-caption"].addEventListener("input", markCampaignDirty);
elements["campaign-script"].addEventListener("input", markCampaignDirty);
document
  .querySelectorAll(".image-choices input")
  .forEach((input) => input.addEventListener("change", markCampaignDirty));
elements["campaign-save"].addEventListener("click", async () => {
  if (!state?.campaign || !campaignDirty) return;
  const imageIds = [...document.querySelectorAll(".image-choices input:checked")].map((input) => input.value);
  const success = await sendAction("editCampaign", {
    revision: state.campaign.revision,
    caption: elements["campaign-caption"].value.trim(),
    script: elements["campaign-script"].value.trim(),
    imageIds,
  });
  if (success) {
    campaignDirty = false;
    announce("Campaign edits saved. Review the exact draft before approving.");
    render();
  }
});
elements["campaign-approve"].addEventListener("click", () => {
  if (campaignDirty) return announce("Save campaign edits before approving the draft.");
  sendAction("approveCampaign", { revision: state.campaign.revision });
});
elements["campaign-export"].addEventListener("click", async () => {
  if (campaignDirty || !state?.campaign?.approved) return;
  if (!(await sendAction("exportCampaign", { revision: state.campaign.revision }))) return;
  const body = state;
  const url = URL.createObjectURL(new Blob([body.export], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ah-bakes-campaign.txt";
  link.click();
  URL.revokeObjectURL(url);
  announce("Campaign text downloaded. It was not posted.");
});

window.addEventListener("pagehide", stopMedia);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopMedia();
});
elements["chat-input"].addEventListener("input", () => {
  if (state) renderOptions();
});
elements["chat-input"].addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    elements["chat-form"].requestSubmit();
  }
});
setBusy(true);
requestState()
  .then(() => setBusy(false))
  .catch((error) => {
    announce(error.message || "The seller workspace could not load. Refresh to try again.");
    elements["draft-status"].textContent = "Workspace unavailable";
  });
