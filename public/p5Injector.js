/** Restrictions for the p5 sketch API. HTML projects keep their normal DOM API. */
(() => {
  const disabledMethods = [
    'close',
    'createWriter',
    'httpDo',
    'httpGet',
    'httpPost',
    'loadBlob',
    'loadBytes',
    'loadJSON',
    'loadStrings',
    'loadTable',
    'loadXML',
    'save',
    'saveCanvas',
    'saveFrames',
    'saveJSON',
    'saveStrings',
    'saveTable',
    'setContent',
    'saveObj',
    'saveStl',
    'saveSVG',
    'saveGif',
    'write',
    'addElement',
    'createA',
    'createAudio',
    'createButton',
    'createCapture',
    'createCheckbox',
    'createColorPicker',
    'createDiv',
    'createElement',
    'createFileInput',
    'createImg',
    'createInput',
    'createP',
    'createRadio',
    'createSelect',
    'createSpan',
    'createVideo',
    'removeElements',
    'select',
    'selectAll',
    'registerAddon',
    'getURL',
    'getURLParams',
    'getURLPath',
  ];
  if (typeof window.p5 !== 'function')
    throw new Error('p5.js must load before p5Injector.js.');
  const restricted = (name) =>
    function () {
      throw new Error(
        `p5.${name}() is disabled in sketch projects. Use an HTML project for page controls.`,
      );
    };
  function restrict(target) {
    for (const name of disabledMethods) {
      if (typeof target[name] === 'function') target[name] = restricted(name);
    }
  }
  // Applied before p5 creates its global sketch, so global and instance APIs agree.
  restrict(window.p5.prototype);
  restrict(window.p5);
  window.hackP5 = (instance) => {
    restrict(instance);
    return instance;
  };
})();
