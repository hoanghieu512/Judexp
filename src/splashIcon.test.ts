import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const RES = 'android/app/src/main/res';

function xml(path: string): Document {
  const doc = new DOMParser().parseFromString(readFileSync(`${RES}/${path}`, 'utf-8'), 'application/xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  return doc;
}

function launchTheme() {
  const style = xml('values/styles.xml').querySelector('style[name="AppTheme.NoActionBarLaunch"]')!;
  const items = [...style.querySelectorAll('item')].map((i) => [i.getAttribute('name'), i.textContent] as const);
  return { parent: style.getAttribute('parent'), items: Object.fromEntries(items) };
}

describe('system splash icon', () => {
  it('does not let the phone shape the cream behind the cyclo', () => {
    const { parent, items } = launchTheme();
    expect(parent).toBe('Theme.SplashScreen');
    expect(items).not.toHaveProperty('windowSplashScreenIconBackgroundColor');
    expect(items.windowSplashScreenAnimatedIcon).toBe('@drawable/splash_icon');
  });

  it('puts the cyclo over the disc, both filling the icon frame', () => {
    const layers = [...xml('drawable/splash_icon.xml').querySelectorAll('layer-list > item')];
    expect(layers.map((l) => l.getAttribute('android:drawable'))).toEqual([
      '@drawable/splash_disc',
      '@mipmap/ic_launcher_foreground',
    ]);
    for (const layer of layers) expect(layer.attributes).toHaveLength(1);
  });

  it('draws a centred round disc as wide as the visible two thirds of the frame', () => {
    const vector = xml('drawable/splash_disc.xml').documentElement;
    expect(vector.getAttribute('android:viewportWidth')).toBe('108');
    expect(vector.getAttribute('android:viewportHeight')).toBe('108');
    const path = vector.querySelector('path')!;
    expect(path.getAttribute('android:fillColor')).toBe('@color/jx_splash_icon_bg');
    expect(path.getAttribute('android:pathData')).toBe('M54,18 a36,36 0 1,1 0,72 a36,36 0 1,1 0,-72 z');
  });
});
