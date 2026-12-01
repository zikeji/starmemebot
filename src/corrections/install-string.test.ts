import { describe, expect, it } from 'vitest';
import { installStringIssues } from './install-string.js';

describe('installStringIssues', () => {
  it('flags the old install strings, typos included, with the new one', () => {
    expect(installStringIssues('I typed starpilothq/stable')).toEqual([
      'typed "starpilothq/stable": that is the old install string, it is now "install.firestar.link"',
    ]);
    expect(installStringIssues('StarPilotHQ/Testing')[0]).toContain('it is now "install.firestar.link/testing"');
    expect(installStringIssues('starpilohq/stabel')[0]).toContain('it is now "install.firestar.link"');
    expect(installStringIssues('starpilothq/dom')[0]).toContain('it is now "install.firestar.link/testing"');
  });

  it('leaves the repo name and unrelated slashes alone', () => {
    expect(installStringIssues('the repo is StarPilotHQ/StarPilot')).toEqual([]);
    expect(installStringIssues('https://github.com/StarPilotHQ/StarPilot')).toEqual([]);
    expect(installStringIssues('and/or 10/10 commaai/openpilot')).toEqual([]);
  });

  it('accepts the new install strings', () => {
    expect(installStringIssues('install.firestar.link and install.firestar.link/testing')).toEqual([]);
    expect(installStringIssues('https://install.firestar.link/stable')).toEqual([]);
    expect(installStringIssues('see https://flash.firestar.link and https://wiki.firestar.link/software/starpilot/')).toEqual([]);
  });

  it('catches misspelled addresses and branch paths', () => {
    expect(installStringIssues('instal.firestar.link')[0]).toContain('the address is misspelled, it should be "install.firestar.link"');
    expect(installStringIssues('install.firestar.com/testing')[0]).toContain('the address is misspelled');
    expect(installStringIssues('install.firestar.link/Testing')).toEqual([
      'typed "install.firestar.link/Testing": "/Testing" must be all lowercase: "install.firestar.link/testing"',
    ]);
    expect(installStringIssues('install.firestar.link/tesitng')[0]).toContain('"/tesitng" is misspelled, it should be "install.firestar.link/testing"');
    expect(installStringIssues('install.firestar.link/dom')[0]).toContain('old branch name, use "install.firestar.link/testing"');
  });
});
