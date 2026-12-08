import { expect } from '@esm-bundle/chai';
import ActionBinder from '../../../../unitylibs/core/workflow/workflow-prompt-upload/action-binder.js';

describe('Prompt upload ActionBinder error toast', () => {
  let block;
  let binder;

  beforeEach(() => {
    block = document.createElement('div');
    document.body.append(block);
    binder = Object.create(ActionBinder.prototype);
    binder.block = block;
    binder.canvasArea = null;
  });

  afterEach(() => {
    block.remove();
  });

  it('moves focus to the close button, not the whole toast', () => {
    binder.showErrorToastMessage('Unsupported file');
    const toast = block.querySelector('.pu-error-toast');
    const closeBtn = toast.querySelector('.verb-errorBtn');
    expect(document.activeElement.className).to.equal(closeBtn.className);
    expect(document.activeElement).to.equal(closeBtn);
    expect(toast.hasAttribute('tabindex')).to.be.false;
  });

  it('hides the toast when Enter is pressed on the focused close button', () => {
    binder.showErrorToastMessage('Unsupported file');
    const toast = block.querySelector('.pu-error-toast');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(toast.classList.contains('hide')).to.be.true;
  });
});
