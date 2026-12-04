/* eslint-disable class-methods-use-this */

import { createTag, getConfig, getUnityPromptConfigsBaseUrl, unityConfig } from '../../../scripts/utils.js';
import TypeaheadUtils from '../../../utils/TypeaheadUtils.js';

let musicCounterId = 0;

function isFireflyRedesign() {
  return !!(document.querySelector('meta[name="theme"][content="firefly-redesign"]')
    || document.querySelector('.theme-firefly-redesign'));
}

function getTextRect(el) {
  const textEl = el.querySelector(':scope > .model-name') || el;
  const textNode = [...textEl.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  if (!textNode) return textEl.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(textNode);
  return range.getBoundingClientRect();
}

function setVerbSelectedOrigin(panel, btnEl, targetEl) {
  const btnTextRect = getTextRect(btnEl);
  const targetTextRect = getTextRect(targetEl);
  panel.style.setProperty('--verb-selected-dx', `${btnTextRect.left - targetTextRect.left}px`);
  panel.style.setProperty('--verb-selected-dy', `${btnTextRect.top - targetTextRect.top}px`);
}

function setComboboxTriggerAriaLabel(triggerBtn, labelText, valueText) {
  const label = (labelText || '').trim();
  const value = (valueText || '').trim();
  triggerBtn.setAttribute('aria-label', value ? `${label}, ${value}` : label);
}

function setBackgroundInert(target, isActive, tracker) {
  if (isActive) {
    tracker.length = 0;
    let node = target;
    while (node && node !== document.body) {
      const current = node;
      const parent = node.parentElement;
      if (parent) {
        [...parent.children].forEach((sibling) => {
          if (sibling !== current && !sibling.hasAttribute('inert')) {
            sibling.setAttribute('inert', '');
            sibling.setAttribute('aria-hidden', 'true');
            tracker.push(sibling);
          }
        });
      }
      node = parent;
    }
  } else {
    tracker.forEach((el) => {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    });
    tracker.length = 0;
  }
}

function createVerbDialogTrapHandler(panel, closeBtn, closeDialog) {
  return (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog();
      e.stopPropagation();
      return;
    }
    if (e.key === 'Tab') {
      const focusable = [closeBtn, ...panel.querySelectorAll('.verb-link')];
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    e.stopPropagation();
  };
}

export default class UnityWidget {
  constructor(target, el, workflowCfg, spriteCon) {
    this.el = el;
    this.target = target;
    this.workflowCfg = workflowCfg;
    this.widget = null;
    this.actionMap = {};
    this.spriteCon = spriteCon;
    this.prompts = null;
    this.models = null;
    this.selectedVerbType = '';
    this.selectedVerbText = '';
    this.selectedModelModule = '';
    this.selectedModelId = '';
    this.selectedModelText = '';
    this.selectedModelVersion = '';
    this.promptItems = [];
    this.genBtn = null;
    this.hasPromptSuggestions = false;
    this.hasModelOptions = false;
    this.lanaOptions = { sampleRate: 100, tags: 'Unity-FF' };
    this.sound = { audio: null, currentTile: null, currentUrl: '' };
    this.durationCache = new Map();
    this.isFireflyRedesign = isFireflyRedesign();
    this.verbDialogInertedEls = [];
    this.verbDialogTrapHandler = null;
    this.musicPrompts = [];
    this.musicPromptQueue = [];
    this.lastMusicPrompt = '';
    this.musicSuggestionPending = false;
  }

  async initWidget() {
    const [widgetWrap, widget, unitySprite] = ['ex-unity-wrap', 'ex-unity-widget', 'unity-sprite-container']
      .map((c) => createTag('div', { class: c }));
    this.widgetWrap = widgetWrap;
    this.widget = widget;
    unitySprite.innerHTML = this.spriteCon;
    this.widgetWrap.append(unitySprite);
    this.workflowCfg.placeholder = this.popPlaceholders();
    const hasPromptPlaceholder = !!this.el.querySelector('.icon-placeholder-prompt');
    const hasSuggestionsPlaceholder = !!this.el.querySelector('.icon-placeholder-suggestions');
    const hasModels = !!this.el.querySelector('[class*="icon-model"]');
    this.hasModelOptions = hasModels;
    this.hasPromptSuggestions = hasPromptPlaceholder && hasSuggestionsPlaceholder;
    if (this.hasModelOptions) await this.getModel();
    const inputWrapper = this.createInpWrap(this.workflowCfg.placeholder);
    await this.ensureSoundModuleLoaded();
    let dropdown = null;
    if (this.hasPromptSuggestions) dropdown = await this.genDropdown(this.workflowCfg.placeholder);
    const comboboxContainer = createTag('div', { class: 'autocomplete' });
    comboboxContainer.append(inputWrapper);
    if (dropdown) comboboxContainer.append(dropdown);
    if (this.isFireflyRedesign) {
      comboboxContainer.classList.add('pb-redesign');
      const verbsContainer = inputWrapper.querySelector('.verbs-container');
      if (verbsContainer) comboboxContainer.prepend(verbsContainer);
    }
    this.widget.append(comboboxContainer);
    if (this.isFireflyRedesign) {
      const legalEl = this.el.querySelector('.icon-legal-disclaimer')?.closest('li');
      if (legalEl) {
        legalEl.querySelector('.icon-legal-disclaimer')?.remove();
        this.widget.append(createTag('p', { class: 'legal-disclaimer' }, legalEl.innerHTML.trim()));
      }
    }
    this.addWidget();
    if (this.workflowCfg.targetCfg.floatPrompt) this.initIO();
    return this.workflowCfg.targetCfg.actionMap;
  }

  async ensureSoundModuleLoaded() {
    if (this.selectedVerbType !== 'sound' || this.soundAugmented) return;
    try {
      const { default: augmentSound } = await import('../../workflow/workflow-firefly/sound-utils.js');
      augmentSound(this);
      this.soundAugmented = true;
    } catch (e) {
      window.lana?.log(`Message: Error loading sound module, Error: ${e}`, this.lanaOptions);
    }
  }

  popPlaceholders() {
    return Object.fromEntries(
      [...this.el.querySelectorAll('[class*="placeholder"]')].map((element) => [
        element.classList[1]?.replace('icon-', '') || '',
        element.closest('li')?.innerText || '',
      ]).filter(([key]) => key),
    );
  }

  closeVerbOrModelMenu(selectedElement, { focusTrigger = true } = {}) {
    const menuContainer = selectedElement?.parentElement;
    if (!menuContainer) return;
    menuContainer.classList.remove('show-menu');
    if (selectedElement.hasAttribute('aria-expanded')) {
      selectedElement.setAttribute('aria-expanded', 'false');
    }
    if (this.isFireflyRedesign && menuContainer.classList.contains('verbs-container')) {
      this.teardownVerbDialog(menuContainer);
    }
    if (focusTrigger) selectedElement.focus();
  }

  teardownVerbDialog(menuContainer) {
    const panel = menuContainer.querySelector('.verb-list-panel');
    if (!panel) return;
    if (this.verbDialogTrapHandler) {
      panel.removeEventListener('keydown', this.verbDialogTrapHandler);
      this.verbDialogTrapHandler = null;
    }
    setBackgroundInert(panel, false, this.verbDialogInertedEls);
  }

  showVerbMenu(selectedElement) {
    const menuContainer = selectedElement.parentElement;
    document.querySelectorAll('.verbs-container').forEach((container) => {
      if (container !== menuContainer) {
        container.classList.remove('show-menu');
        const otherTrigger = container.querySelector('.selected-verb');
        if (otherTrigger?.hasAttribute('aria-expanded')) otherTrigger.setAttribute('aria-expanded', 'false');
        if (this.isFireflyRedesign) this.teardownVerbDialog(container);
      }
    });
    const panel = selectedElement.nextElementSibling;
    if (panel?.hasAttribute('style')) panel.removeAttribute('style');
    const isVerbOrModelBtn = selectedElement.classList.contains('selected-verb')
      || selectedElement.classList.contains('selected-model');
    if (this.isFireflyRedesign && panel && isVerbOrModelBtn
      && !menuContainer.classList.contains('show-menu')) {
      const btnRect = selectedElement.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      panel.style.setProperty('--verb-origin-x', `${btnRect.left - panelRect.left}px`);
      panel.style.setProperty('--verb-origin-y', `${btnRect.top - panelRect.top}px`);
      panel.style.setProperty('--verb-origin-w', `${btnRect.width}px`);
      panel.style.setProperty('--verb-origin-h', `${btnRect.height}px`);
      const selectedLink = panel.querySelector('.verb-item.selected .verb-link');
      if (selectedLink) {
        setVerbSelectedOrigin(panel, selectedElement, selectedLink);
      }
    }
    menuContainer.classList.toggle('show-menu');
    if (selectedElement.hasAttribute('aria-expanded')) {
      selectedElement.setAttribute('aria-expanded', menuContainer.classList.contains('show-menu') ? 'true' : 'false');
    }
  }

  hidePromptDropdown(exceptElement = null) {
    const dropdown = this.widget.querySelector('.prompt-dropdown-container');
    if (dropdown && !dropdown.classList.contains('hidden')) {
      dropdown.classList.add('hidden');
      dropdown.setAttribute('inert', '');
      dropdown.setAttribute('aria-hidden', 'true');
    }
    if (this.selectedVerbType === 'sound') {
      this.resetAllSoundVariations?.(dropdown);
    }
    const modelDropdown = this.widget.querySelector('.models-container');
    const modelButton = modelDropdown?.querySelector('.selected-model');
    if (modelDropdown && modelDropdown.classList.contains('show-menu') && modelButton !== exceptElement) {
      modelDropdown.classList.remove('show-menu');
      modelButton?.setAttribute('aria-expanded', 'false');
    }
    const verbDropdown = this.widget.querySelector('.verbs-container');
    const verbButton = verbDropdown?.querySelector('.selected-verb');
    if (verbDropdown && verbDropdown.classList.contains('show-menu') && verbButton !== exceptElement) {
      verbDropdown.classList.remove('show-menu');
      if (verbButton?.hasAttribute('aria-expanded')) verbButton.setAttribute('aria-expanded', 'false');
      if (this.isFireflyRedesign) this.teardownVerbDialog(verbDropdown);
    }
  }

  updateAnalytics(verb) {
    if (this.promptItems && this.promptItems.length > 0) {
      this.promptItems.forEach((item) => {
        const ariaLabel = item.getAttribute('aria-label') || '';
        item.setAttribute('daa-ll', `${ariaLabel.slice(0, 20)}--${verb}--Prompt suggestion`);
      });
    }
    if (this.genBtn) {
      this.genBtn.setAttribute('daa-ll', `Generate--${verb}`);
    }
  }

  clearSelectedModelState() {
    this.selectedModelId = '';
    this.selectedModelVersion = '';
    this.selectedModelModule = '';
    this.selectedModelText = '';
  }

  handleVerbLinkClick(link, verbList, selectedElement, menuIcon, inputPlaceHolder, modelList) {
    return (e) => {
      e.preventDefault();
      e.stopPropagation();
      const useDialogButton = !modelList && this.isFireflyRedesign;
      verbList.querySelectorAll('.verb-link').forEach((listLink) => {
        listLink.parentElement.classList.remove('selected');
        if (useDialogButton) listLink.removeAttribute('aria-current');
        else listLink.setAttribute('aria-selected', 'false');
      });
      if (this.isFireflyRedesign) {
        setVerbSelectedOrigin(verbList, selectedElement, link);
      }
      const menuContainer = selectedElement.parentElement;
      const fromToggle = !modelList && this.verbToggleSelecting;
      if (!fromToggle) menuContainer.classList.toggle('show-menu');
      if (selectedElement.hasAttribute('aria-expanded')) {
        selectedElement.setAttribute('aria-expanded', menuContainer.classList.contains('show-menu') ? 'true' : 'false');
      }
      link.parentElement.classList.add('selected');
      if (useDialogButton) link.setAttribute('aria-current', 'true');
      else link.setAttribute('aria-selected', 'true');
      if (useDialogButton && !menuContainer.classList.contains('show-menu')) {
        this.teardownVerbDialog(menuContainer);
      }
      if (modelList) {
        this.selectedModelId = link.getAttribute('data-model-id');
        this.selectedModelVersion = link.getAttribute('data-model-version');
        this.selectedModelModule = link.getAttribute('data-model-module');
        this.selectedModelText = link.textContent.trim();
        const copiedNodes = link.cloneNode(true).childNodes;
        copiedNodes[0].remove();
        selectedElement.replaceChildren(...copiedNodes, menuIcon);
        selectedElement.dataset.selectedModelId = this.selectedModelId;
        selectedElement.dataset.selectedModelVersion = this.selectedModelVersion;
        setComboboxTriggerAriaLabel(selectedElement, verbList.dataset.triggerLabel || verbList.getAttribute('aria-label'), this.selectedModelText);
      } else {
        this.selectedVerbType = link.getAttribute('data-verb-type');
        this.selectedVerbText = link.textContent.trim();
        if (this.isFireflyRedesign) selectedElement.replaceChildren(this.selectedVerbText, menuIcon);
        else selectedElement.replaceChildren(...this.verbTriggerContent(this.selectedVerbText, link.querySelector('img')?.src), menuIcon);
        selectedElement.dataset.selectedVerb = this.selectedVerbType;
        setComboboxTriggerAriaLabel(selectedElement, verbList.dataset.triggerLabel || verbList.getAttribute('aria-label'), this.selectedVerbText);
        const inpField = this.widget.querySelector('.inp-field');
        if (inpField) {
          inpField.placeholder = this.resolveVerbPlaceholder(this.workflowCfg.placeholder, this.selectedVerbType);
        }
        this.syncVerbToggle();
      }
      if (!fromToggle) selectedElement.focus();
      this.ensureSoundModuleLoaded();
      const verbsWithoutPromptSuggestions = this.workflowCfg.targetCfg?.verbsWithoutPromptSuggestions ?? [];
      if (!verbsWithoutPromptSuggestions.includes(this.selectedVerbType)) this.updateDropdownForVerb(this.selectedVerbType);
      else this.widgetWrap.dispatchEvent(new CustomEvent('firefly-reinit-action-listeners'));
      if (link.getAttribute('data-model-module') !== this.selectedVerbType) {
        const oldModelContainer = this.widget.querySelector('.models-container');
        const modelDropdown = this.modelDropdown();
        if (oldModelContainer) {
          if (modelDropdown.length > 1) {
            const newModelContainer = createTag('div', { class: 'models-container', 'aria-label': 'Model options' });
            newModelContainer.append(...modelDropdown);
            oldModelContainer.replaceWith(newModelContainer);
          } else {
            oldModelContainer.remove();
            this.clearSelectedModelState();
          }
        } else if (modelDropdown.length > 1) {
          const actionContainer = this.widget.querySelector('.action-container');
          if (actionContainer) {
            const newModelContainer = createTag('div', { class: 'models-container', 'aria-label': 'Prompt options' });
            newModelContainer.append(...modelDropdown);
            const shuffle = this.musicShuffle?.parentElement === actionContainer ? this.musicShuffle : null;
            actionContainer.insertBefore(newModelContainer, shuffle);
          }
        } else this.clearSelectedModelState();
      }
      this.widgetWrap.setAttribute('data-selected-verb', this.selectedVerbType);
      if (!modelList) this.updateMusicMode();
      if (this.selectedModelId) this.widgetWrap.setAttribute('data-selected-model-id', this.selectedModelId);
      else this.widgetWrap.removeAttribute('data-selected-model-id');
      if (this.selectedModelVersion) this.widgetWrap.setAttribute('data-selected-model-version', this.selectedModelVersion);
      else this.widgetWrap.removeAttribute('data-selected-model-version');
      this.updateAnalytics(this.selectedVerbType);
      if (this.genBtn) {
        const img = this.genBtn.querySelector('img[src*=".svg"]');
        const label = this.computeGenBtnLabel();
        this.genBtn.setAttribute('aria-label', label);
        if (img) img.setAttribute('alt', label);
      }
    };
  }

  createDropdownItems(items, listContainer, selectedElement, menuIcon, inputPlaceHolder, isModelList) {
    const fragment = document.createDocumentFragment();
    const useDialogButton = !isModelList && this.isFireflyRedesign;
    items.forEach((item, idx) => {
      const {
        name,
        type,
        icon,
        module,
        id,
        version,
      } = item;
      const listItem = createTag('li', {
        class: 'verb-item',
        role: 'presentation',
      });
      const selectedIcon = createTag('span', { class: 'selected-icon' }, '<svg><use xlink:href="#unity-checkmark-icon"></use></svg>');
      const nameContainer = isModelList && createTag('span', { class: 'model-name' }, name.trim());
      const content = `<img loading="lazy" src="${icon}" alt="" />${nameContainer ? nameContainer.outerHTML : name}`;
      const link = useDialogButton
        ? createTag('button', {
          type: 'button',
          class: 'verb-link',
          'data-verb-type': type,
        }, content)
        : createTag('a', {
          href: '#',
          class: isModelList ? 'verb-link model-link' : 'verb-link',
          ...(!isModelList && { 'data-verb-type': type }),
          ...(isModelList && { 'data-model-module': module }),
          ...(isModelList && { 'data-model-id': id }),
          ...(isModelList && { 'data-model-version': version }),
          'aria-selected': 'false',
          role: 'option',
        }, content);
      if (idx === 0) {
        listItem.classList.add('selected');
        if (useDialogButton) link.setAttribute('aria-current', 'true');
        else link.setAttribute('aria-selected', 'true');
      }
      link.prepend(selectedIcon);
      listItem.append(link);
      fragment.append(listItem);
    });
    listContainer.append(fragment);
    listContainer.addEventListener('click', (e) => {
      const link = e.target.closest('.verb-link');
      if (!link) return;
      this.handleVerbLinkClick(link, listContainer, selectedElement, menuIcon, inputPlaceHolder, isModelList)(e);
    });
  }

  verbDropdown() {
    const verbs = this.el.querySelectorAll('[class*="icon-verb"]');
    const inputPlaceHolder = this.el.querySelector('.icon-placeholder-input').parentElement.textContent;
    const selectedVerbType = verbs[0]?.className.split('-')[2];
    const selectedVerb = verbs[0]?.nextElementSibling;
    const labelText = this.workflowCfg?.placeholder?.['placeholder-verb-label'] || 'Select a feature';
    const selectedElement = createTag('button', {
      class: 'selected-verb',
      'data-selected-verb': selectedVerbType,
    }, `${selectedVerb?.textContent.trim()}`);
    if (this.isFireflyRedesign) {
      selectedElement.setAttribute('aria-haspopup', 'dialog');
      selectedElement.setAttribute('aria-controls', 'verb-dialog');
    } else {
      selectedElement.setAttribute('aria-expanded', 'false');
      selectedElement.setAttribute('aria-controls', 'media-menu');
      selectedElement.setAttribute('aria-haspopup', 'listbox');
      selectedElement.setAttribute('role', 'combobox');
    }
    this.selectedVerbType = selectedVerbType;
    this.widgetWrap.setAttribute('data-selected-verb', this.selectedVerbType);
    this.selectedVerbText = selectedVerb?.textContent.trim();
    setComboboxTriggerAriaLabel(selectedElement, labelText, this.selectedVerbText);
    if (verbs.length <= 1) {
      selectedElement.setAttribute('disabled', 'true');
      return [selectedElement];
    }
    this.widgetWrap.classList.add('verb-options');
    const menuIcon = createTag('span', { class: 'menu-icon' }, '<svg aria-hidden="true" focusable="false"><use xlink:href="#unity-chevron-icon"></use></svg>');
    const verbList = createTag('ul', { class: 'verb-list' });
    verbList.dataset.triggerLabel = labelText;
    if (!this.isFireflyRedesign) {
      verbList.id = 'media-menu';
      verbList.setAttribute('role', 'listbox');
      verbList.setAttribute('aria-label', labelText);
    }
    verbList.setAttribute('style', 'display: none;');
    if (this.isFireflyRedesign) selectedElement.append(menuIcon);
    else selectedElement.replaceChildren(...this.verbTriggerContent(this.selectedVerbText, selectedVerb?.href), menuIcon);

    const focusSelectedOrFirstOption = () => {
      if (selectedElement.getAttribute('aria-expanded') !== 'true') return;
      const options = [...verbList.querySelectorAll('.verb-link')];
      const selected = options.find((option) => option.getAttribute('aria-selected') === 'true');
      (selected || options[0])?.focus();
    };
    const matchVerbTypeahead = TypeaheadUtils.createMatcher();
    let panel = verbList;
    let closeBtn;
    if (this.isFireflyRedesign) {
      const headingId = 'verb-dialog-title';
      const header = createTag('div', { class: 'verb-list-header' });
      const label = createTag('h2', { class: 'verb-list-label', id: headingId }, labelText);
      closeBtn = createTag('button', {
        type: 'button',
        class: 'verb-list-close',
        'aria-label': 'Close',
      }, '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>');
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeVerbOrModelMenu(selectedElement);
      });
      header.append(label, closeBtn);
      panel = createTag('div', {
        class: 'verb-list-panel',
        id: 'verb-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': headingId,
        tabindex: '-1',
      });
      panel.setAttribute('style', 'display: none;');
      verbList.removeAttribute('style');
      panel.append(header, verbList);
    }
    if (this.isFireflyRedesign) {
      const toggleVerbDialog = () => {
        this.hidePromptDropdown(selectedElement);
        this.showVerbMenu(selectedElement);
        const menuContainer = selectedElement.parentElement;
        if (!menuContainer.classList.contains('show-menu')) {
          this.teardownVerbDialog(menuContainer);
          return;
        }
        setBackgroundInert(panel, true, this.verbDialogInertedEls);
        this.verbDialogTrapHandler = createVerbDialogTrapHandler(
          panel,
          closeBtn,
          () => this.closeVerbOrModelMenu(selectedElement),
        );
        panel.addEventListener('keydown', this.verbDialogTrapHandler);
        closeBtn.focus();
      };
      selectedElement.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleVerbDialog();
      }, true);
      selectedElement.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          toggleVerbDialog();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closeVerbOrModelMenu(selectedElement);
        }
      });
    } else {
      const handleDocumentClick = (e) => {
        const menuContainer = selectedElement.parentElement;
        if (!menuContainer.contains(e.target)) {
          document.removeEventListener('click', handleDocumentClick);
          this.closeVerbOrModelMenu(selectedElement, { focusTrigger: false });
        }
      };
      const openVerbMenuIfClosed = () => {
        if (selectedElement.getAttribute('aria-expanded') === 'true') return;
        this.hidePromptDropdown(selectedElement);
        this.showVerbMenu(selectedElement);
        document.addEventListener('click', handleDocumentClick);
      };
      selectedElement.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hidePromptDropdown(selectedElement);
        this.showVerbMenu(selectedElement);
        focusSelectedOrFirstOption();
        document.addEventListener('click', handleDocumentClick);
      }, true);
      selectedElement.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          openVerbMenuIfClosed();
          focusSelectedOrFirstOption();
          return;
        }
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          e.stopPropagation();
          openVerbMenuIfClosed();
          const options = [...verbList.querySelectorAll('.verb-link')];
          (e.key === 'Home' ? options[0] : options[options.length - 1])?.focus();
          return;
        }
        if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          openVerbMenuIfClosed();
          const options = [...verbList.querySelectorAll('.verb-link')];
          matchVerbTypeahead(options, e.key)?.focus();
          return;
        }
        if (e.key === 'Escape' || e.code === 27) {
          e.preventDefault();
          e.stopPropagation();
          this.closeVerbOrModelMenu(selectedElement);
        }
      });
    }
    verbs[0]?.classList.add('selected');
    const verbsData = Array.from(verbs).map((verb) => ({
      name: verb.nextElementSibling?.textContent.trim(),
      type: verb.classList[1].split('-')[2],
      icon: verb.nextElementSibling?.href,
    }));
    this.createDropdownItems(verbsData, verbList, selectedElement, menuIcon, inputPlaceHolder, false);
    if (!this.isFireflyRedesign && verbsData.length === 2) {
      this.verbToggle = this.createVerbToggle(verbsData, verbList, labelText);
    }
    return [selectedElement, panel];
  }

  verbTriggerContent(text, iconSrc) {
    const label = createTag('span', { class: 'selected-verb-text' }, text);
    if (!iconSrc) return [label];
    return [createTag('img', { class: 'selected-verb-icon', src: iconSrc, alt: '', 'aria-hidden': 'true' }), label];
  }

  createVerbToggle(verbsData, verbList, labelText) {
    const toggle = createTag('div', { class: 'verb-toggle', role: 'radiogroup', 'aria-label': labelText });
    verbsData.forEach(({ name, type }, idx) => {
      const btn = createTag('button', {
        type: 'button',
        class: 'verb-toggle-btn',
        role: 'radio',
        'data-verb-type': type,
        'aria-checked': idx === 0 ? 'true' : 'false',
        tabindex: idx === 0 ? '0' : '-1',
      }, name);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.getAttribute('aria-checked') === 'true') return;
        const link = verbList.querySelector(`.verb-link[data-verb-type="${type}"]`);
        if (!link) return;
        this.hidePromptDropdown();
        this.verbToggleSelecting = true;
        try {
          link.click();
        } finally {
          this.verbToggleSelecting = false;
        }
      });
      toggle.append(btn);
    });
    toggle.addEventListener('keydown', (e) => {
      const btns = [...toggle.querySelectorAll('.verb-toggle-btn')];
      const idx = btns.indexOf(e.target);
      if (idx < 0) return;
      const rtl = getComputedStyle(toggle).direction === 'rtl';
      const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
      let next;
      if (step) next = (idx + step + btns.length) % btns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      else if (e.key === 'Enter' || e.key === ' ') next = idx;
      else return;
      e.preventDefault();
      e.stopPropagation();
      btns[next].click();
      btns[next].focus();
    });
    return toggle;
  }

  syncVerbToggle() {
    this.verbToggle?.querySelectorAll('.verb-toggle-btn').forEach((btn) => {
      const selected = btn.dataset.verbType === this.selectedVerbType;
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
    });
  }

  modelDropdown() {
    if (!this.hasModelOptions) return [];
    if (!Array.isArray(this.models)) return [];
    const models = this.models.filter((obj) => obj.module === this.selectedVerbType);
    if (!Array.isArray(models) || models.length === 0) return [];
    const inputPlaceHolder = this.el.querySelector('.icon-placeholder-input').parentElement.textContent;
    const selectedModelType = models[0].id;
    const selectedModelVersion = models[0].version;
    const selectedModelModule = models[0].module;
    const nameContainer = createTag('span', { class: 'model-name' }, models[0].name.trim());
    const labelText = this.workflowCfg?.placeholder?.['placeholder-model-label'] || 'Select a model';
    const selectedElement = createTag('button', {
      class: 'selected-model',
      'aria-expanded': 'false',
      'aria-controls': 'model-menu',
      'aria-haspopup': 'listbox',
      role: 'combobox',
      'data-selected-model-id': selectedModelType,
      'data-selected-model-version': selectedModelVersion,
      'data-selected-model-module': selectedModelModule,
    }, `<img src="${models[0].icon}" alt="" />${nameContainer.outerHTML}`);
    this.selectedModelModule = selectedModelModule;
    this.selectedModelId = selectedModelType;
    this.selectedModelVersion = selectedModelVersion;
    this.widgetWrap.setAttribute('data-selected-model-id', this.selectedModelId);
    this.widgetWrap.setAttribute('data-selected-model-version', this.selectedModelVersion);
    this.widgetWrap.setAttribute('data-selected-verb', this.selectedVerbType);
    this.selectedModelText = models[0].name.trim();
    setComboboxTriggerAriaLabel(selectedElement, labelText, this.selectedModelText);
    const menuIcon = createTag('span', { class: 'menu-icon' }, '<svg><use xlink:href="#unity-chevron-icon"></use></svg>');
    const listItems = createTag('ul', { class: 'verb-list', id: 'model-menu', role: 'listbox', 'aria-label': labelText });
    listItems.setAttribute('style', 'display: none;');
    selectedElement.append(menuIcon);
    const handleDocumentClick = (e) => {
      const menuContainer = selectedElement.parentElement;
      if (!menuContainer.contains(e.target)) {
        document.removeEventListener('click', handleDocumentClick);
        this.closeVerbOrModelMenu(selectedElement, { focusTrigger: false });
      }
    };

    const focusSelectedOrFirstOption = () => {
      if (selectedElement.getAttribute('aria-expanded') !== 'true') return;
      const options = [...listItems.querySelectorAll('.verb-link')];
      const selected = options.find((option) => option.getAttribute('aria-selected') === 'true');
      (selected || options[0])?.focus();
    };
    const matchModelTypeahead = TypeaheadUtils.createMatcher();
    const openModelMenuIfClosed = () => {
      if (selectedElement.getAttribute('aria-expanded') === 'true') return;
      this.hidePromptDropdown(selectedElement);
      this.showVerbMenu(selectedElement);
      document.addEventListener('click', handleDocumentClick);
    };
    selectedElement.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hidePromptDropdown(selectedElement);
      this.showVerbMenu(selectedElement);
      focusSelectedOrFirstOption();
      document.addEventListener('click', handleDocumentClick);
    }, true);
    selectedElement.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        openModelMenuIfClosed();
        focusSelectedOrFirstOption();
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        openModelMenuIfClosed();
        const options = [...listItems.querySelectorAll('.verb-link')];
        (e.key === 'Home' ? options[0] : options[options.length - 1])?.focus();
        return;
      }
      if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        openModelMenuIfClosed();
        const options = [...listItems.querySelectorAll('.verb-link')];
        matchModelTypeahead(options, e.key)?.focus();
        return;
      }
      if (e.key === 'Escape' || e.code === 27) {
        e.preventDefault();
        e.stopPropagation();
        this.closeVerbOrModelMenu(selectedElement);
      }
    });
    this.createDropdownItems(models, listItems, selectedElement, menuIcon, inputPlaceHolder, true);
    return [selectedElement, listItems];
  }

  resolveVerbPlaceholder(ph, verbType) {
    return ph[`placeholder-input-${verbType}`] || ph['placeholder-input'];
  }

  createInpWrap(ph) {
    const inpWrap = createTag('div', { class: 'inp-wrap' });
    const actWrap = createTag('div', { class: 'act-wrap' });
    const verbDropdown = this.verbDropdown();
    const inpField = createTag('textarea', {
      id: 'promptInput',
      class: 'inp-field',
      type: 'text',
      placeholder: this.resolveVerbPlaceholder(ph, this.selectedVerbType),
      'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox',
      'aria-controls': 'prompt-dropdown',
      'aria-activedescendant': '',
      'data-lenis-prevent': '',
      ...(this.isFireflyRedesign && { rows: '1' }),
    });
    const dropdown = this.widget.querySelector('.prompt-dropdown-container');
    inpField.addEventListener('focus', () => {
      inpField.placeholder = '';
      this.hidePromptDropdown();
    });
    inpField.addEventListener('blur', () => {
      inpField.placeholder = this.resolveVerbPlaceholder(this.workflowCfg.placeholder, this.selectedVerbType);
    });
    inpField.addEventListener('click', () => this.resetAllSoundVariations?.(dropdown));
    inpField.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.widgetWrap.dispatchEvent(new CustomEvent('firefly-analytics', {
        detail: {
          adobeEventName: 'Enter Prompt|UnityWidget',
          splunkData: { action: 'enter-prompt' },
        },
      }));
    });
    inpField.addEventListener('input', () => this.resetAllSoundVariations?.(dropdown));
    const modelDropdown = this.modelDropdown();
    const genBtn = this.createActBtn(this.el.querySelector('.icon-generate')?.closest('li'), 'gen-btn');
    actWrap.append(genBtn);
    const actionContainer = createTag('div', { class: 'action-container' });
    const promptLabelText = ph['placeholder-prompt-label'] || 'Enter prompt';
    const hasDropdowns = verbDropdown.length > 1 || modelDropdown.length > 1;
    const inpGroup = hasDropdowns ? createTag('fieldset', { class: 'inp-fieldset' }) : inpWrap;
    const useLegend = hasDropdowns && !this.isFireflyRedesign;
    const promptLabel = useLegend
      ? createTag('legend', { class: 'inp-field-label' }, promptLabelText)
      : createTag('label', { for: 'promptInput', class: 'inp-field-label' }, promptLabelText);
    if (hasDropdowns && this.isFireflyRedesign) {
      const groupLabelText = ph['placeholder-group-label'] || 'Enter prompt and select model to generate.';
      inpGroup.append(createTag('legend', { class: 'sr-only' }, groupLabelText));
    }
    let inpFieldSlot;
    if (this.isFireflyRedesign) {
      inpFieldSlot = createTag('div', { class: 'inp-text-wrap' });
      inpFieldSlot.append(promptLabel, inpField);
    } else {
      inpGroup.append(promptLabel);
      inpFieldSlot = inpField;
    }
    if (verbDropdown.length > 1) {
      const verbBtn = createTag('div', { class: 'verbs-container', 'aria-label': 'Media options' });
      verbBtn.append(...verbDropdown);
      if (this.verbToggle) actionContainer.append(this.verbToggle);
      actionContainer.append(verbBtn);
      if (this.isFireflyRedesign) {
        const actionBar = createTag('div', { class: 'action-bar' });
        actionBar.append(actionContainer, actWrap);
        inpGroup.append(inpFieldSlot, actionBar);
      } else {
        inpGroup.append(inpFieldSlot, actionContainer, actWrap);
      }
    } else if (this.isFireflyRedesign && this.el.querySelector('.icon-verb-music')) {
      const actionBar = createTag('div', { class: 'action-bar' });
      actionBar.append(actionContainer, actWrap);
      inpGroup.append(inpFieldSlot, actionBar);
    } else {
      inpGroup.append(inpFieldSlot, actWrap);
    }
    if (modelDropdown.length > 1) {
      const modelBtn = createTag('div', { class: 'models-container', 'aria-label': 'Model options' });
      modelBtn.append(...modelDropdown);
      actionContainer.append(modelBtn);
    }
    if (hasDropdowns) inpWrap.append(inpGroup);
    if (this.el.querySelector('.icon-verb-music')) {
      if (!actionContainer.parentElement
        && (actionContainer.children.length || this.el.querySelector('.icon-shuffle'))) {
        actWrap.before(actionContainer);
      }
      this.createMusicControls(inpField, actionContainer, actWrap);
    }
    return inpWrap;
  }

  createMusicControls(input, actionContainer, actWrap) {
    this.musicPromptLimit = Number(this.workflowCfg.targetCfg.limits?.['music-max-char-limit']);
    if (!Number.isInteger(this.musicPromptLimit) || this.musicPromptLimit <= 0) {
      throw new Error('Music prompt requires a positive integer limits.music-max-char-limit in the target config.');
    }
    this.musicInput = input;
    this.musicInputAria = ['aria-autocomplete', 'aria-haspopup', 'aria-controls', 'aria-activedescendant', 'maxlength']
      .map((name) => [name, input.getAttribute(name)]);
    this.musicPrompts = [...new Set([...this.el.querySelectorAll('.icon-music-prompt')].map((icon) => {
      const row = icon.closest('li')?.cloneNode(true);
      row?.querySelector('.icon-music-prompt')?.remove();
      const prompt = row?.textContent.trim() || '';
      if (!prompt || prompt.length > this.musicPromptLimit) {
        window.lana?.log(`Music prompt authoring requires non-empty suggestions of at most ${this.musicPromptLimit} characters.`, this.lanaOptions);
        return '';
      }
      return prompt;
    }).filter(Boolean))];
    const shuffleRow = this.el.querySelector('.icon-shuffle')?.closest('li');
    if (shuffleRow) {
      const labelRow = shuffleRow.cloneNode(true);
      labelRow.querySelector('.icon-shuffle')?.remove();
      labelRow.querySelectorAll('img').forEach((img) => img.remove());
      const label = labelRow.textContent.trim() || 'Shuffle';
      this.musicShuffle = createTag('button', {
        type: 'button',
        class: 'shuffle-btn',
        'aria-label': label,
      });
      const icon = shuffleRow.querySelector('img')?.cloneNode(true);
      if (icon) {
        icon.alt = '';
        icon.setAttribute('aria-hidden', 'true');
        this.musicShuffle.append(icon);
      }
      this.musicShuffle.append(createTag('span', { class: 'shuffle-txt' }, label));
      this.musicShuffle.disabled = !this.musicPrompts.length;
      if (this.musicShuffle.disabled) {
        window.lana?.log('Music Shuffle is authored without any valid music prompt suggestions.', this.lanaOptions);
      }
      this.musicShuffle.addEventListener('click', () => {
        this.shuffleMusicPrompt();
        this.widgetWrap.dispatchEvent(new CustomEvent('firefly-analytics', {
          detail: {
            adobeEventName: 'Click on Shuffle Button|UnityWidget',
            splunkData: { action: 'shuffle' },
          },
        }));
      });
      this.musicShuffle.addEventListener('touchstart', () => {}, { passive: true });
      actionContainer.append(this.musicShuffle);
      this.musicAnnouncement = createTag('span', {
        class: 'music-prompt-announcement',
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': 'true',
      });
      actionContainer.append(this.musicAnnouncement);
    }
    musicCounterId += 1;
    this.musicCounter = createTag('span', {
      class: 'music-prompt-count',
      id: `music-prompt-count-${musicCounterId}`,
      hidden: '',
    });
    actWrap.prepend(this.musicCounter);
    input.addEventListener('input', () => {
      if (this.selectedVerbType !== 'music') return;
      this.setMusicSuggestionPending(false);
      this.updateMusicCount();
    });
    input.addEventListener('click', () => {
      if (this.selectedVerbType !== 'music' || !this.musicSuggestionPending) return;
      this.setMusicSuggestionPending(false);
      if (input.selectionStart === 0 && input.selectionEnd === 0) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    this.updateMusicMode();
  }

  updateMusicMode() {
    if (!this.musicInput) return;
    const active = this.selectedVerbType === 'music';
    const input = this.musicInput;
    if (this.musicShuffle) this.musicShuffle.hidden = !active;
    if (this.musicAnnouncement) this.musicAnnouncement.hidden = !active;
    this.musicCounter.hidden = !active;
    this.setMusicSuggestionPending(false);
    if (active) {
      this.musicInputAria.forEach(([name]) => input.removeAttribute(name));
      input.maxLength = this.musicPromptLimit;
      const description = new Set((input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
      description.add(this.musicCounter.id);
      input.setAttribute('aria-describedby', [...description].join(' '));
      this.hidePromptDropdown();
      this.updateMusicCount();
    } else {
      input.removeAttribute('aria-invalid');
      this.musicInputAria.forEach(([name, value]) => {
        if (value !== null) input.setAttribute(name, value);
        else input.removeAttribute(name);
      });
      const description = (input.getAttribute('aria-describedby') || '').split(/\s+/)
        .filter((id) => id && id !== this.musicCounter.id).join(' ');
      if (description) input.setAttribute('aria-describedby', description);
      else input.removeAttribute('aria-describedby');
    }
  }

  setMusicSuggestionPending(pending) {
    this.musicSuggestionPending = pending;
    this.musicInput.classList.toggle('is-suggested', pending);
  }

  updateMusicCount() {
    const characters = this.musicInput.value.length;
    const ph = this.workflowCfg.placeholder;
    const characterLabel = ph['placeholder-character-count-label'] || 'Characters';
    this.musicCounter.textContent = `${characters}/${this.musicPromptLimit}`;
    this.musicCounter.setAttribute('aria-label', `${characterLabel}: ${characters}/${this.musicPromptLimit}`);
    this.musicInput.setAttribute('aria-invalid', characters > this.musicPromptLimit ? 'true' : 'false');
  }

  shuffleMusicPrompt() {
    if (this.selectedVerbType !== 'music' || !this.musicPrompts.length) return;
    if (!this.musicPromptQueue.length) {
      this.musicPromptQueue = [...this.musicPrompts];
      for (let i = this.musicPromptQueue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.musicPromptQueue[i], this.musicPromptQueue[j]] = [this.musicPromptQueue[j], this.musicPromptQueue[i]];
      }
      const last = this.musicPromptQueue.length - 1;
      if (last > 0 && this.musicPromptQueue[last] === this.lastMusicPrompt) {
        [this.musicPromptQueue[0], this.musicPromptQueue[last]] = [this.musicPromptQueue[last], this.musicPromptQueue[0]];
      }
    }
    this.lastMusicPrompt = this.musicPromptQueue.pop();
    this.musicInput.value = this.lastMusicPrompt;
    this.musicInput.dispatchEvent(new Event('input', { bubbles: true }));
    this.setMusicSuggestionPending(true);
    if (this.musicAnnouncement) this.musicAnnouncement.textContent = this.lastMusicPrompt;
  }

  getLimitedDisplayPrompts(prompts) {
    const shuffled = prompts.sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 3).map(({ prompt, assetid, variations }) => ({
      prompt,
      assetid,
      variations,
    }));
  }

  addPromptItemsToDropdown(dropdown, prompts, placeholder) {
    this.promptItems = [];
    prompts.forEach(({ prompt, assetid, variations }, idx) => {
      const item = createTag('li', {
        id: assetid,
        class: 'drop-item',
        role: 'option',
        tabindex: '0',
        'aria-label': prompt,
        'aria-description': `${placeholder['placeholder-prompt']} ${placeholder['placeholder-suggestions']}`,
        'daa-ll': `${prompt.slice(0, 20)}--${this.selectedVerbType}--Prompt suggestion`,
      });
      const iconWrap = createTag('span', { class: 'prompt-icon' }, '<svg><use xlink:href="#unity-prompt-icon"></use></svg>');
      const text = createTag('span', { class: 'drop-text' }, prompt);
      item.append(iconWrap, text);
      dropdown.append(item);
      this.promptItems.push(item);

      if (this.selectedVerbType === 'sound') this.addSoundSuggestionHandlers(dropdown, item, { prompt, variations }, idx + 1);
    });
  }

  async genDropdown(ph) {
    if (!this.hasPromptSuggestions) return null;
    const promptDropdownContainer = createTag('div', { class: 'prompt-dropdown-container drop hidden', 'aria-hidden': 'true' });
    const dd = createTag('ul', {
      id: 'prompt-dropdown',
      class: 'prompt-suggestions-list',
      'daa-lh': 'Marquee',
      role: 'listbox',
      'aria-labelledby': 'promptInput',
    });
    const titleCon = createTag('div', { class: 'drop-title-con' });
    const title = createTag('span', { class: 'drop-title', id: 'prompt-suggestions' }, `${ph['placeholder-prompt']} ${ph['placeholder-suggestions']}`);
    titleCon.append(title);
    const prompts = await this.getPrompt(this.selectedVerbType);
    const limited = this.getLimitedDisplayPrompts(prompts);
    this.addPromptItemsToDropdown(dd, limited, ph);
    promptDropdownContainer.append(titleCon, dd, this.createFooter(ph));
    if (!this.outsideDropdownHandler) {
      this.outsideDropdownHandler = (ev) => {
        if (this.widgetWrap && window.getComputedStyle(this.widgetWrap).pointerEvents === 'none') return;
        const wrapper = this.widget.querySelector('.autocomplete');
        if (wrapper && wrapper.contains(ev.target)) return;
        if (promptDropdownContainer && !promptDropdownContainer.classList.contains('hidden') && !promptDropdownContainer.contains(ev.target)) {
          this.hidePromptDropdown();
        }
      };
      setTimeout(() => document.addEventListener('click', this.outsideDropdownHandler, true), 0);
    }
    return promptDropdownContainer;
  }

  createFooter(ph) {
    const footer = createTag('div', { class: 'drop-footer' });
    const tipEl = this.el.querySelector('.icon-tip')?.closest('li');
    const tipCon = createTag('div', { id: 'tip-content', class: 'tip-con', tabindex: '-1', role: 'note', 'aria-label': `${ph['placeholder-tip']} ${tipEl?.innerText}` }, '<svg><use xlink:href="#unity-info-icon"></use></svg>');
    const tipText = createTag('span', { class: 'tip-text', id: 'tip-text' }, `${ph['placeholder-tip']}:`);
    const tipDesc = createTag('span', { class: 'tip-desc', id: 'tip-desc' }, tipEl?.innerText || '');
    tipCon.append(tipText, tipDesc);
    const legalEl = this.el.querySelector('.icon-legal')?.closest('li');
    const legalCon = createTag('div', { class: 'legal-con' });
    const legalLink = legalEl?.querySelector('a');
    const legalText = createTag('a', { href: legalLink?.href || '#', class: 'legal-text' }, legalLink?.innerText || 'Legal');
    legalCon.append(legalText);
    footer.append(tipCon, legalCon);
    return footer;
  }

  computeGenBtnLabel() {
    const base = (this.genBtnBaseText || 'Generate').trim();
    const verb = (this.selectedVerbText || '').trim();
    if (!verb) return base;
    if (this.selectedVerbType === 'music' && base.toLowerCase().endsWith(` ${verb.toLowerCase()}`)) return base;
    return verb.toLowerCase().startsWith(base.toLowerCase()) ? verb : `${base} ${verb}`;
  }

  createActBtn(cfg, cls) {
    if (!cfg) return null;
    const txt = (cfg.innerText?.trim() || '').split('\n')[0];
    this.genBtnBaseText = txt;
    const img = cfg.querySelector('img[src*=".svg"]');
    const label = this.computeGenBtnLabel();
    if (img) img.setAttribute('alt', label);
    const btn = createTag('button', {
      type: 'button',
      class: `unity-act-btn ${cls}`,
      'daa-ll': `Generate--${this.selectedVerbType}`,
      'aria-label': label,
    });
    if (img) btn.append(createTag('div', { class: 'btn-ico' }, img));
    if (txt) btn.append(createTag('div', { class: 'btn-txt' }, txt));
    this.genBtn = btn;
    return btn;
  }

  addWidget() {
    const interactArea = this.target.querySelector(this.workflowCfg.targetCfg.selector)
      || this.target.querySelector('.copy');
    const para = interactArea?.querySelector(this.workflowCfg.targetCfg.target);
    this.widgetWrap.append(this.widget);
    if (para && this.workflowCfg.targetCfg.insert === 'before') para.before(this.widgetWrap);
    else if (para) para.after(this.widgetWrap);
    else interactArea?.appendChild(this.widgetWrap);
  }

  async loadPrompts() {
    const { locale } = getConfig();
    const baseUrl = getUnityPromptConfigsBaseUrl();
    const promptFile = locale.prefix && locale.prefix !== '/'
      ? `${baseUrl}${locale.prefix}/unity/configs/prompt/firefly-prompt.json`
      : `${baseUrl}/unity/configs/prompt/firefly-prompt.json`;
    const promptRes = await fetch(promptFile);
    if (!promptRes.ok) {
      throw new Error('Failed to fetch prompts.');
    }
    const promptJson = await promptRes.json();
    this.prompts = this.createPromptMap(promptJson?.content?.data);
  }

  async getPrompt(verb) {
    if (verb === 'music') return [];
    if (!this.hasPromptSuggestions) return [];
    try {
      if (!this.prompts || Object.keys(this.prompts).length === 0) await this.loadPrompts();
      return (this.prompts?.[verb] || []).filter((item) => item.prompt && item.prompt.trim() !== '');
    } catch (e) {
      window.lana?.log(`Message: Error loading promts, Error: ${e}`, this.lanaOptions);
      return [];
    }
  }

  async loadModels() {
    const baseUrl = getUnityPromptConfigsBaseUrl();
    const modelFile = `${baseUrl}/unity/configs/prompt/model-picker.json`;
    const results = await fetch(modelFile);
    if (!results.ok) {
      throw new Error('Failed to fetch models.');
    }
    const modelJson = await results.json();
    this.models = modelJson?.content?.data;
  }

  async getModel() {
    if (!this.hasModelOptions) return [];
    try {
      if (!this.models || Object.keys(this.models).length === 0) await this.loadModels();
      return this.models;
    } catch (e) {
      window.lana?.log(`Message: Error loading models, Error: ${e}`, this.lanaOptions);
      return [];
    }
  }

  createPromptMap(data) {
    const promptMap = {};
    if (Array.isArray(data)) {
      data.forEach((item) => {
        const itemEnv = item.env || 'prod';
        if (item.verb && item.prompt && itemEnv === unityConfig.env) {
          if (!promptMap[item.verb]) promptMap[item.verb] = [];
          let variations = [];
          if (item.verb === 'sound') {
            const ph = this.workflowCfg?.placeholder || {};
            const labels = Object.keys(ph)
              .filter((k) => k.startsWith('placeholder-variation-label-'))
              .map((k) => ({ idx: Number.parseInt(k.split('-').pop(), 10), val: (ph[k] || '').trim() }))
              .filter(({ idx, val }) => Number.isFinite(idx) && val)
              .sort((a, b) => a.idx - b.idx)
              .map(({ val }) => val);
            let urls = [];
            if (typeof item.variationUrls === 'string' && item.variationUrls.trim()) {
              const parts = item.variationUrls.split(/\s*,\s*https:\/\//);
              urls = parts.map((part, idx) => {
                const trimmed = part.trim();
                return idx === 0 ? trimmed : `https://${trimmed}`;
              }).filter((url) => url);
            }
            variations = labels.map((lbl, idx) => ({ label: lbl, url: urls[idx] || '' }));
          }
          promptMap[item.verb].push({ prompt: item.prompt, assetid: item.assetid, variations });
        }
      });
    }
    return promptMap;
  }

  createModelMap(data) {
    const modelMap = {};
    if (Array.isArray(data)) {
      data.forEach((item) => {
        if (item.type) {
          if (!modelMap[item.module]) modelMap[item.module] = [];
          modelMap[item.module].push({ name: item.name, id: item.id, version: item.version, icon: item.icon });
        }
      });
    }
    return modelMap;
  }

  async updateDropdownForVerb(verb) {
    if (verb === 'music') return;
    if (!this.hasPromptSuggestions) return;
    await this.ensureSoundModuleLoaded();
    const dropdown = this.widget.querySelector('#prompt-dropdown');
    if (!dropdown) return;
    dropdown.querySelectorAll('.drop-item').forEach((item) => item.remove());
    const prompts = await this.getPrompt(verb);
    if (this.selectedVerbType === 'music') return;
    const limited = this.getLimitedDisplayPrompts(prompts);
    this.addPromptItemsToDropdown(dropdown, limited, this.workflowCfg.placeholder);
    this.widgetWrap.dispatchEvent(new CustomEvent('firefly-reinit-action-listeners'));
  }
}
