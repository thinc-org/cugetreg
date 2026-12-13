import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('component color tokens preserve the original light palette and separate dark colors', () => {
  const css = readFileSync(
    new URL('../../../packages/ui/src/lib/app.css', import.meta.url),
    'utf8',
  );
  const light = css.slice(css.indexOf('@theme {'));
  const dark = css.match(/\.dark \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(dark);

  const colors = [
    ['surface', 'var(--neutral-white)', 'var(--neutral-50)'],
    [
      'sidebar-rail',
      'var(--neutral-white)',
      'var(--color-surface-container-lowest)',
    ],
    ['home-field', '#f1f3f7', 'var(--color-surface-container-lowest)'],
    ['home-label', 'var(--color-gray-400)', 'var(--color-on-surface-var)'],
    ['home-heading', '#000000', 'var(--color-on-surface)'],
    [
      'home-sort-foreground',
      'var(--color-gray-700)',
      'var(--color-on-surface)',
    ],
    ['course-chip', '#4a4b57', 'var(--color-primary)'],
    ['section-foreground', '#000000', 'var(--color-on-surface)'],
    ['section-muted', '#6f7593', 'var(--color-on-surface-var)'],
    ['section-border', '#e6e8f0', 'var(--color-surface-container-low)'],
    ['section-header-border', '#eceef4', 'var(--color-surface-container-low)'],
    ['section-heading', '#4a70c6', 'var(--color-primary)'],
  ];

  for (const [name, lightValue, darkValue] of colors) {
    assert.ok(
      light.includes(`--color-${name}: ${lightValue};`),
      `${name}: light`,
    );
    assert.ok(dark.includes(`--color-${name}: ${darkValue};`), `${name}: dark`);
  }
});

test('theme initializes before app content, including when storage is blocked', () => {
  const html = readFileSync(
    new URL('../src/app.html', import.meta.url),
    'utf8',
  );
  const script = html.match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(script);
  assert.ok(html.indexOf('</script>') < html.indexOf('%sveltekit.head%'));

  for (const stored of [
    'dark',
    'light',
    null,
    'invalid',
    new Error('blocked'),
  ]) {
    for (const prefersDark of [false, true]) {
      let dark;
      runInNewContext(script[1], {
        localStorage: {
          getItem(key) {
            assert.equal(key, 'cugetreg:themeOverride');
            if (stored instanceof Error) throw stored;
            return stored;
          },
        },
        window: {
          matchMedia: () => ({ matches: prefersDark }),
        },
        document: {
          documentElement: {
            classList: {
              toggle(name, enabled) {
                assert.equal(name, 'dark');
                dark = enabled;
              },
            },
          },
        },
      });
      assert.equal(
        dark,
        stored === 'dark' ? true : stored === 'light' ? false : prefersDark,
      );
    }
  }
});
