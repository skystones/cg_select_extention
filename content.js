(() => {
  const LOG_PREFIX = "[ModelSelector]";
  const TARGET_LABELS = [
    "GPT-5.1 Thinking",
    "ChatGPT 5.1 Thinking",
    "ChatGPT 5.1",
    "GPT-5.1"
  ];
  const LEGACY_LABELS = ["レガシー", "レガシーモデル", "Legacy"];
  const DROPDOWN_HINTS = ["ChatGPT", "GPT", "Model", "モデル"];
  const MAX_DROPDOWN_RETRIES = 20;
  const MAX_TARGET_RETRIES = 20;
  const RETRY_DELAY_MS = 400;
  const MENU_OPEN_DELAY_MS = 250;

  let selectionCompleted = false;

  // Check if the current URL is exactly the root ChatGPT page.
  const isRootChatGPTPage = () => {
    try {
      const url = new URL(window.location.href);
      return url.origin === "https://chatgpt.com" && url.pathname === "/";
    } catch (error) {
      console.warn(`${LOG_PREFIX} failed to parse URL`, error);
      return false;
    }
  };

  // Simple sleep helper to wait for DOM updates.
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Normalize text for matching.
  const normalizeText = (text) => (text || "").replace(/\s+/g, " ").trim();

  // Find elements whose text includes any of the given labels.
  const findElementsByText = (labels, selector) => {
    const nodes = Array.from(document.querySelectorAll(selector));
    return nodes.filter((node) => {
      const text = normalizeText(node.textContent);
      return labels.some((label) => text.includes(label));
    });
  };

  // Try to locate the model dropdown button.
  const findModelDropdownButton = () => {
    const testIdButton = document.querySelector('[data-testid*="model" i]');
    if (testIdButton) {
      return testIdButton;
    }

    const ariaButton = document.querySelector('[aria-label*="model" i]');
    if (ariaButton) {
      return ariaButton;
    }

    const roleButtons = findElementsByText(DROPDOWN_HINTS, 'button,[role="button"]');
    if (roleButtons.length > 0) {
      return roleButtons[0];
    }

    const fallbackButtons = findElementsByText(DROPDOWN_HINTS, "*");
    return fallbackButtons[0] || null;
  };

  // Click an element if possible.
  const safeClick = (element, label) => {
    if (!element) {
      return false;
    }
    console.debug(`${LOG_PREFIX} clicking ${label}`);
    element.click();
    return true;
  };

  // Hover and click a legacy group entry to open nested menu.
  const triggerLegacyGroup = () => {
    const legacyElements = findElementsByText(LEGACY_LABELS, 'button,[role="button"],a,div,span');
    if (legacyElements.length === 0) {
      console.debug(`${LOG_PREFIX} legacy group not found`);
      return false;
    }
    const legacyElement = legacyElements[0];
    console.debug(`${LOG_PREFIX} activating legacy group`);
    legacyElement.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    legacyElement.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    legacyElement.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    legacyElement.click();
    return true;
  };

  // Find the target model option and click it.
  const selectTargetModel = () => {
    const candidates = findElementsByText(
      TARGET_LABELS,
      'button,[role="button"],a,div,span'
    );
    if (candidates.length === 0) {
      return false;
    }
    return safeClick(candidates[0], "target model");
  };

  // Retry helper for async lookup.
  const retryUntil = async (fn, retries, delayMs, label) => {
    for (let attempt = 0; attempt < retries; attempt += 1) {
      const result = fn();
      if (result) {
        console.debug(`${LOG_PREFIX} found ${label} on attempt ${attempt + 1}`);
        return result;
      }
      await sleep(delayMs);
    }
    console.warn(`${LOG_PREFIX} failed to find ${label}`);
    return null;
  };

  // Main selection flow.
  const selectModelOnce = async () => {
    if (selectionCompleted) {
      console.debug(`${LOG_PREFIX} selection already completed`);
      return;
    }

    if (!isRootChatGPTPage()) {
      console.debug(`${LOG_PREFIX} not on root page, skipping`);
      return;
    }

    selectionCompleted = true;

    const dropdownButton = await retryUntil(
      findModelDropdownButton,
      MAX_DROPDOWN_RETRIES,
      RETRY_DELAY_MS,
      "model dropdown"
    );

    if (!dropdownButton) {
      return;
    }

    safeClick(dropdownButton, "model dropdown");
    await sleep(MENU_OPEN_DELAY_MS);

    const initialSelection = await retryUntil(
      selectTargetModel,
      MAX_TARGET_RETRIES,
      RETRY_DELAY_MS,
      "target model"
    );

    if (initialSelection) {
      console.debug(`${LOG_PREFIX} target model selected directly`);
      return;
    }

    const legacyOpened = triggerLegacyGroup();
    if (!legacyOpened) {
      console.warn(`${LOG_PREFIX} legacy group unavailable`);
      return;
    }

    await sleep(MENU_OPEN_DELAY_MS);

    const legacySelection = await retryUntil(
      selectTargetModel,
      MAX_TARGET_RETRIES,
      RETRY_DELAY_MS,
      "target model after legacy"
    );

    if (legacySelection) {
      console.debug(`${LOG_PREFIX} target model selected via legacy group`);
    } else {
      console.warn(`${LOG_PREFIX} target model not found after legacy group`);
    }
  };

  // Ensure the script runs after DOM is available.
  const init = () => {
    console.debug(`${LOG_PREFIX} initializing`);
    selectModelOnce().catch((error) => {
      console.warn(`${LOG_PREFIX} selection failed`, error);
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
