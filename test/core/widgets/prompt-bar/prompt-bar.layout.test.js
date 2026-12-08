import { expect } from '@esm-bundle/chai';
import { setViewport } from '@web/test-runner-commands';

describe('Prompt bar presentation', () => {
  let stylesheet;
  let host;
  let originalViewport;

  before(async () => {
    originalViewport = { width: window.innerWidth, height: window.innerHeight };
    stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/unitylibs/core/widgets/prompt-bar/prompt-bar.css';
    await new Promise((resolve, reject) => {
      stylesheet.onload = resolve;
      stylesheet.onerror = reject;
      document.head.append(stylesheet);
    });
  });

  beforeEach(() => {
    host = document.createElement('div');
    host.className = 'upload-marquee unity-enabled';
    host.style.cssText = '--spacing-l: 32px; width: 80%;';
    host.innerHTML = `
      <div class="interactive-area">
        <div class="ex-unity-wrap">
          <div class="ex-unity-widget">
            <div class="autocomplete"><div class="inp-wrap">
              <label class="inp-field-label">Enter prompt</label>
            </div></div>
          </div>
        </div>
      </div>`;
    document.body.append(host);
  });

  afterEach(() => host.remove());

  after(async () => {
    stylesheet.remove();
    await setViewport(originalViewport);
  });

  ['upload-marquee', 'hero-marquee'].forEach((marquee) => {
    ['light', 'dark'].forEach((theme) => {
      it(`uses the neutral label color in a ${theme} ${marquee}`, () => {
        host.className = `${marquee} unity-enabled`;
        host.querySelector('.interactive-area').classList.add(theme);
        host.style.setProperty('--Alias-content-neutral-subdued-default', '#505050');
        const label = host.querySelector('.inp-field-label');

        expect(getComputedStyle(label).color).to.equal('rgb(219, 219, 219)');
      });
    });
  });

  [false, true].forEach((redesign) => {
    it(`uses the expected suggestions dropdown radius (redesign: ${redesign})`, () => {
      const autocomplete = host.querySelector('.autocomplete');
      autocomplete.classList.toggle('pb-redesign', redesign);
      const dropdown = document.createElement('div');
      dropdown.className = 'prompt-dropdown-container drop';
      autocomplete.append(dropdown);

      expect(getComputedStyle(dropdown).borderRadius).to.equal(redesign ? '16px' : '24px');
    });
  });

  [320, 400].forEach((containerWidth) => {
    it(`keeps Generate width consistent across viewports in a ${containerWidth}px prompt bar`, async () => {
      const autocomplete = host.querySelector('.autocomplete');
      autocomplete.style.width = `${containerWidth}px`;
      autocomplete.querySelector('.inp-wrap').innerHTML = `
        <div class="act-wrap">
          <button class="unity-act-btn gen-btn">
            <span class="btn-ico" style="width: 20px; height: 20px;"></span>
            <span class="btn-txt">Generate</span>
          </button>
        </div>`;
      const button = autocomplete.querySelector('.gen-btn');
      let expectedWidth;

      await [1280, 1024, 768].reduce(async (previous, width) => {
        await previous;
        await setViewport({ width, height: 900 });
        const style = getComputedStyle(button);
        expect(style.padding).to.equal('7px 12px');
        const buttonWidth = button.getBoundingClientRect().width;
        if (expectedWidth === undefined) expectedWidth = buttonWidth;
        expect(buttonWidth).to.equal(expectedWidth);
      }, Promise.resolve());
    });
  });

  it('preserves the redesigned prompt bar label color', () => {
    host.querySelector('.autocomplete').classList.add('pb-redesign');
    const label = host.querySelector('.inp-field-label');

    expect(getComputedStyle(label).color).to.equal('rgba(248, 248, 248, 0.7)');
  });

  it('adapts each prompt bar independently within the same desktop page', async () => {
    await setViewport({ width: 1440, height: 900 });
    host.querySelector('.interactive-area').innerHTML = [349, 720].map((width) => `
      <div class="ex-unity-wrap verb-options">
        <div class="ex-unity-widget">
          <div class="autocomplete" style="width: ${width}px">
            <div class="inp-wrap">
              <div class="action-container">
                <div class="verb-toggle">
                  <button class="verb-toggle-btn">Music</button>
                  <button class="verb-toggle-btn">Image</button>
                </div>
                <div class="verbs-container">
                  <button class="selected-verb"><span class="selected-verb-text">Music</span></button>
                </div>
                <div class="models-container">
                  <button class="selected-model"><span class="model-name">Music One</span></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`).join('');
    const [narrow, wide] = host.querySelectorAll('.autocomplete');

    expect(getComputedStyle(narrow.querySelector('.verb-toggle')).display).to.equal('none');
    expect(getComputedStyle(narrow.querySelector('.verbs-container')).display).to.equal('flex');
    expect(getComputedStyle(narrow.querySelector('.model-name')).display).to.equal('none');
    expect(getComputedStyle(wide.querySelector('.verb-toggle')).display).not.to.equal('none');
    expect(getComputedStyle(wide.querySelector('.verbs-container')).display).to.equal('none');
    expect(getComputedStyle(wide.querySelector('.model-name')).display).not.to.equal('none');
  });

  [375, 900, 1440].forEach((width) => {
    ['upload-marquee', 'firefly-model-showcase theme-two'].forEach((marquee) => {
      ['verbs-container', 'models-container'].forEach((container) => {
        it(`aligns ${container} with its trigger 8px below the ${marquee} prompt bar at ${width}px`, async () => {
          await setViewport({ width, height: 900 });
          host.className = `${marquee} unity-enabled`;
          host.querySelector('.ex-unity-wrap').classList.add('verb-options');
          const prompt = host.querySelector('.inp-wrap');
          prompt.insertAdjacentHTML('beforeend', `
            <div class="action-container">
              <div class="${container} show-menu">
                <button class="selected-verb">Select</button>
                <ul class="verb-list"><li class="verb-item">Option</li></ul>
              </div>
            </div>`);
          const menu = host.querySelector('.verb-list');
          const trigger = host.querySelector('.selected-verb');
          ['ltr', 'rtl'].forEach((direction) => {
            host.dir = direction;
            menu.getAnimations().forEach((animation) => animation.finish());
            const menuRect = menu.getBoundingClientRect();
            const triggerRect = trigger.getBoundingClientRect();

            expect(menuRect.top - prompt.getBoundingClientRect().bottom).to.be.closeTo(8, 0.1);
            expect(menuRect[direction === 'rtl' ? 'right' : 'left'])
              .to.be.closeTo(triggerRect[direction === 'rtl' ? 'right' : 'left'], 0.1);
          });
        });
      });
    });
  });

  [375, 599, 600, 1024, 1440].forEach((width) => {
    ['ltr', 'rtl'].forEach((direction) => {
      it(`aligns the prompt bar with its widget at ${width}px in ${direction}`, async () => {
        await setViewport({ width, height: 900 });
        host.dir = direction;
        const widget = host.querySelector('.ex-unity-widget').getBoundingClientRect();
        const prompt = host.querySelector('.autocomplete').getBoundingClientRect();

        expect(prompt.width).to.be.closeTo(widget.width, 0.1);
        expect(prompt.left).to.be.closeTo(widget.left, 0.1);
        expect(prompt.right).to.be.closeTo(widget.right, 0.1);
      });
    });
  });
});
