import { describe, it, expect } from 'vitest';
import { looksLikeFullPlate, looksLikePlate, normalizePlate, normalizeName, restaurantKey, dishKey } from './keys';

describe('normalizePlate', () => {
  it('strips separators and upper-cases', () => {
    expect(normalizePlate('59H1-234.56')).toBe('59H123456');
    expect(normalizePlate('59-H1 23456')).toBe('59H123456');
    expect(normalizePlate(' 59h1 234 56 ')).toBe('59H123456');
  });

  it('reads Đ as D, so an MĐ plate never lands on the M plate with the same numbers', () => {
    expect(normalizePlate('59MĐ1-234.56')).toBe('59MD123456');
    expect(normalizePlate('59mđ1 23456')).toBe('59MD123456');
    expect(normalizePlate('59MD1-234.56')).toBe('59MD123456');
    expect(normalizePlate('59M1-234.56')).toBe('59M123456');
  });

  it('reads the eth that OCR writes for Đ as D', () => {
    expect(normalizePlate('59MÐ1-234.56')).toBe('59MD123456');
    expect(normalizePlate('59mð1-234.56')).toBe('59MD123456');
  });
});

describe('looksLikePlate', () => {
  it('recognises a whole plate, a plate typed loosely, and a run of its digits', () => {
    expect(looksLikePlate('59H1-234.56')).toBe(true);
    expect(looksLikePlate('59h1')).toBe(true);
    expect(looksLikePlate('29LD 123.45')).toBe(true);
    expect(looksLikePlate('23456')).toBe(true);
  });

  it('recognises a plate with Đ in its series', () => {
    expect(looksLikePlate('59MĐ1-234.56')).toBe(true);
    expect(looksLikePlate('59mđ1')).toBe(true);
    expect(looksLikePlate('59MÐ1-234.56')).toBe(true);
  });

  it('does not take a name for a plate, even one with a number in it', () => {
    expect(looksLikePlate('Bún Bò Huế 14')).toBe(false);
    expect(looksLikePlate('pho 2000')).toBe(false);
    expect(looksLikePlate('Anh Tuấn')).toBe(false);
    expect(looksLikePlate('H')).toBe(false);
  });
});

describe('looksLikeFullPlate', () => {
  it('recognises a complete plate however it is written', () => {
    expect(looksLikeFullPlate('59H1-234.56')).toBe(true);
    expect(looksLikeFullPlate('51A-123.45')).toBe(true);
    expect(looksLikeFullPlate('29LD-123.45')).toBe(true);
    expect(looksLikeFullPlate('51A1234')).toBe(true);
  });

  it('recognises a complete plate with Đ in its series', () => {
    expect(looksLikeFullPlate('59MĐ1-234.56')).toBe(true);
    expect(looksLikeFullPlate('59mđ1 23456')).toBe(true);
    expect(looksLikeFullPlate('59MÐ1-234.56')).toBe(true);
    expect(looksLikeFullPlate('59mđ1')).toBe(false);
  });

  it('does not take a half-typed plate or a name for a complete plate', () => {
    expect(looksLikeFullPlate('59h1')).toBe(false);
    expect(looksLikeFullPlate('23456')).toBe(false);
    expect(looksLikeFullPlate('Bún bò Huế 14')).toBe(false);
    expect(looksLikeFullPlate('')).toBe(false);
  });
});

describe('normalizeName', () => {
  it('strips diacritics, lower-cases, collapses spaces', () => {
    expect(normalizeName('  Bún   Bò Huế 14 ')).toBe('bun bo hue 14');
  });

  it('maps the Vietnamese d with stroke to a plain d', () => {
    expect(normalizeName('Đặc Biệt')).toBe('dac biet');
  });

  it('maps the eth that OCR writes for Đ to a plain d', () => {
    expect(normalizeName('Quán Ðức')).toBe('duc');
    expect(normalizeName('Cà phê ðen')).toBe('ca phe den');
  });

  it('joins a single letter to the number after it, so "Q.1", "Q 1" and "Q1" are one place', () => {
    expect(normalizeName('Phở Q.1')).toBe('pho q1');
    expect(normalizeName('Phở Q. 1')).toBe('pho q1');
    expect(normalizeName('Phở Q 1')).toBe('pho q1');
    expect(normalizeName('Phở Q1')).toBe('pho q1');
    expect(normalizeName('Quán Q.10 P.5')).toBe('q10 p5');
  });

  it('leaves a number after a whole word, or before a letter, on its own', () => {
    expect(normalizeName('Phở 24')).toBe('pho 24');
    expect(normalizeName('Phở số 1')).toBe('pho so 1');
    expect(normalizeName('Bún chả 2.4')).toBe('bun cha 2 4');
    expect(normalizeName('Kem 3 K')).toBe('kem 3 k');
  });

  it('treats punctuation as a word break, so the same place written two ways gets one key', () => {
    expect(normalizeName('Cơm Tấm Ba Ghi - Q7')).toBe('com tam ba ghi q7');
    expect(normalizeName('Com tam Ba Ghi Q7')).toBe('com tam ba ghi q7');
    expect(normalizeName('Bánh mì Huỳnh-Hoa')).toBe('banh mi huynh hoa');
    expect(normalizeName('Quán "Ngon", Q.1')).toBe('ngon q1');
  });

  it('drops apostrophes without breaking the word', () => {
    expect(normalizeName("McDonald's")).toBe('mcdonalds');
  });

  it('keeps letters from scripts other than Vietnamese', () => {
    expect(normalizeName('Sushi 寿司')).toBe('sushi 寿司');
  });

  it('strips only leading generic prefixes', () => {
    expect(normalizeName('Quán Bún Bò')).toBe('bun bo');
    expect(normalizeName('Tiệm Cơm Tấm')).toBe('com tam');
    expect(normalizeName('Nhà Hàng Ngon')).toBe('ngon');
    expect(normalizeName('Cửa Hàng Tiện Lợi')).toBe('tien loi');
    expect(normalizeName('Phở Quán Mới')).toBe('pho quan moi');
  });

  it('keeps a leading word that only looks like a generic prefix once its marks are gone', () => {
    expect(normalizeName('Quân Mập')).toBe('quan map');
    expect(normalizeName('Quản Lý Coffee')).toBe('quan ly coffee');
    expect(normalizeName('Nhà Hằng Bistro')).toBe('nha hang bistro');
    expect(normalizeName('Tiêm Nail')).toBe('tiem nail');
    expect(normalizeName('Quân Mập'.normalize('NFD'))).toBe('quan map');
  });

  it('strips a generic prefix written with its own marks or with none, in any case or Unicode form', () => {
    for (const name of ['Quán Mập', 'QUÁN MẬP', 'Quan Map', ' "Quán" Mập', 'Quán Mập'.normalize('NFD')]) {
      expect(normalizeName(name), name).toBe('map');
    }
    for (const name of ['Nhà Hàng Ngon', 'nha hang ngon', 'Nhà hang Ngon', 'Nhà-Hàng  Ngon']) {
      expect(normalizeName(name), name).toBe('ngon');
    }
    expect(normalizeName('TIỆM Nail')).toBe('nail');
    expect(normalizeName('cua hang Tiện Lợi')).toBe('tien loi');
  });

  it('keeps a leading "Quận", which only looks like "Quán" once its marks are gone', () => {
    expect(normalizeName('Quận 1 Bistro')).toBe('quan 1 bistro');
    expect(normalizeName('QUẬN 1 Bistro')).toBe('quan 1 bistro');
    expect(normalizeName('Quận 1 Bistro'.normalize('NFD'))).toBe('quan 1 bistro');
    expect(normalizeName(' "Quận 1" Bistro')).toBe('quan 1 bistro');
    expect(normalizeName('Quán 1 Bistro')).toBe('1 bistro');
    expect(normalizeName('Quán Quận 1')).toBe('quan 1');
  });
});

describe('restaurantKey', () => {
  it('is the normalized name, so the same place keeps one key across visits', () => {
    expect(restaurantKey('Quán Bún Bò Huế 14')).toBe('bun bo hue 14');
    expect(restaurantKey('  bun bo hue 14  ')).toBe('bun bo hue 14');
  });
});

describe('dishKey', () => {
  it('scopes a dish under its restaurant', () => {
    expect(dishKey('bun bo hue 14', 'Bún Bò Đặc Biệt')).toBe('bun bo hue 14::bun bo dac biet');
  });
});
