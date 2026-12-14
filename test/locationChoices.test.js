import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { REGION_CITIES, fillCityOptions } from '../public/js/locations.js';

describe('Build 10 region and city choices', () => {
  it('contains the requested regions and narrows cities to the selected region', () => {
    const previousOption = globalThis.Option;
    globalThis.Option = function Option(text, value) { return { text, value }; };
    try {
      assert.deepEqual(Object.keys(REGION_CITIES), [
        'Lagos State', 'Federal Capital Territory (FCT)', 'Rivers State',
      ]);
      const select = {
        options: [],
        replaceChildren(...options) { this.options = options; },
        add(option) { this.options.push(option); },
      };
      fillCityOptions(select, 'Federal Capital Territory (FCT)');
      assert.deepEqual(select.options.map(({ value }) => value), [
        '', 'Abuja Municipal Area Council (AMAC)', 'Gwagwalada', 'Bwari', 'Kuje', 'Kubwa',
      ]);
      fillCityOptions(select, 'Lagos State');
      assert.deepEqual(select.options.map(({ value }) => value), [
        '', 'Ikeja', 'Lekki', 'Surulere', 'Yaba', 'Lagos Island',
      ]);
    } finally {
      if (previousOption === undefined) delete globalThis.Option;
      else globalThis.Option = previousOption;
    }
  });
});
