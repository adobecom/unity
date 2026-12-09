export default class FireflyPage {
  constructor(page) {
    this.page = page;
    // Firefly locators
    this.unityWrapper = this.page.locator('.ex-unity-wrap');
    this.imageVerbButton = this.unityWrapper.locator('button.selected-verb[data-selected-verb="image"]');
    // Tag-agnostic: gen-btn is a <button>, verb-link is <a> or <button> depending on variant
    this.imageVerbLink = this.unityWrapper.locator('.verb-link[data-verb-type="image"]');
    this.generateImageButton = this.unityWrapper.locator('.gen-btn[aria-label="Generate image"]');
    this.generateVectorButton = this.unityWrapper.locator('.gen-btn[aria-label="Generate vector"]');
    this.videoVerbButton = this.unityWrapper.locator('button.selected-verb[data-selected-verb="video"]');
    this.vectorVerbLink = this.unityWrapper.locator('.verb-link[data-verb-type="vector"]');
    this.videoVerbLink = this.unityWrapper.locator('.verb-link[data-verb-type="video"]');
    this.generateVideoButton = this.unityWrapper.locator('.gen-btn[aria-label="Generate video"]');
    // Pages with exactly two verbs show a toggle instead of the verb dropdown (at widths >= 350px)
    this.verbToggle = this.unityWrapper.locator('.verb-toggle');
    this.promptInput = this.unityWrapper.locator('textarea#promptInput');
    this.promptDropdown = this.unityWrapper.locator('ul#prompt-dropdown');
    this.promptSuggestions = this.unityWrapper.locator('ul#prompt-dropdown li.drop-item').first();
    this.tipLabel = this.unityWrapper.locator('span#tip-text');
    this.tipDescription = this.unityWrapper.locator('span#tip-desc');
    this.legalLink = this.unityWrapper.locator('.legal-con a');
    // this.legalLink = this.unityWrapper.locator('.legal-con a.legal-text[href*="adobe-gen-ai-user-guidelines.html"]');
  }

  verbToggleButton(verb) {
    return this.verbToggle.locator(`.verb-toggle-btn[data-verb-type="${verb}"]`);
  }

  selectedVerbControl(verb) {
    return this.verbToggle.locator(`.verb-toggle-btn[data-verb-type="${verb}"][aria-checked="true"]`)
      .or(this.unityWrapper.locator(`button.selected-verb[data-selected-verb="${verb}"]`))
      .first();
  }

  async selectVerb(fromVerb, toVerb) {
    if (await this.verbToggle.isVisible()) {
      await this.verbToggleButton(toVerb).click({ noWaitAfter: true });
    } else {
      await this.unityWrapper.locator(`button.selected-verb[data-selected-verb="${fromVerb}"]`).click({ noWaitAfter: true });
      const verbLink = this.unityWrapper.locator(`.verb-link[data-verb-type="${toVerb}"]`);
      await verbLink.waitFor({ state: 'visible', timeout: 10000 });
      await verbLink.click({ noWaitAfter: true });
    }
    await this.page.waitForTimeout(1000);
  }

  async fillPromptAndWaitForSuggestions(text) {
    await this.promptInput.clear();
    await this.promptInput.fill(text);
    await this.page.waitForTimeout(500);
    await this.waitForPromptSuggestions();
  }

  async fillPromptForGeneration(text) {
    await this.promptInput.clear();
    await this.promptInput.fill(text);
    await this.page.waitForTimeout(200);
  }

  async waitForPromptSuggestions(timeout = 10000) {
    try {
      await this.promptDropdown.waitFor({ state: 'visible', timeout: timeout / 2 });
      await this.promptSuggestions.waitFor({ state: 'visible', timeout: timeout / 2 });
    } catch (error) {
      await this.promptInput.click();
      await this.page.waitForTimeout(500);
      await this.promptSuggestions.waitFor({ state: 'visible', timeout: 2000 });
    }
  }
}
