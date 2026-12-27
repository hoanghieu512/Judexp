import { describe, it, expect } from 'vitest';
import { looksLikeFullPlate, looksLikePlate, normalizePlate, normalizeName, restaurantKey, bareRestaurantKey, dishKey, couldBePlate, foldName } from './keys';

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
  it('keeps one key for the same name across visits', () => {
    expect(restaurantKey('Bún Bò Huế 14')).toBe('bun bo hue 14');
    expect(restaurantKey('  bun bo hue 14  ')).toBe('bun bo hue 14');
    expect(restaurantKey('Phở Ngon Q.1')).toBe(restaurantKey('Phở Ngon Q1'));
  });

  it('keeps the generic prefix, so two places that differ only by it stay two', () => {
    expect(restaurantKey('Quán Ngon')).toBe('quán ngon');
    expect(restaurantKey('Nhà hàng Ngon')).toBe('nhà hàng ngon');
    expect(restaurantKey('Tiệm Ngon')).toBe('tiệm ngon');
    expect(restaurantKey('Cửa hàng Ngon')).toBe('cửa hàng ngon');
    expect(restaurantKey('Ngon')).toBe('ngon');
  });

  it('writes the prefix one way, however it was typed', () => {
    for (const name of ['Quán Mập', 'QUÁN MẬP', 'Quan Map', ' "Quán" Mập', 'Quán Mập'.normalize('NFD')]) {
      expect(restaurantKey(name), name).toBe('quán map');
    }
  });

  it('keeps "Quân" and "Quận" apart from "Quán"', () => {
    expect(restaurantKey('Quân Mập')).toBe('quan map');
    expect(restaurantKey('Quận 1 Bistro')).toBe('quan 1 bistro');
    expect(restaurantKey('Quán 1 Bistro')).toBe('quán 1 bistro');
  });

  it('is a plain folded name when the generic word is all there is', () => {
    expect(restaurantKey('Quán')).toBe('quan');
    expect(restaurantKey(' - ')).toBe('');
  });
});

describe('bareRestaurantKey', () => {
  it('drops the generic prefix a key carries, and nothing else', () => {
    expect(bareRestaurantKey('quán map')).toBe('map');
    expect(bareRestaurantKey('nhà hàng ngon')).toBe('ngon');
    expect(bareRestaurantKey('quan map')).toBe('quan map');
  });
});

describe('dishKey', () => {
  it('scopes a dish under the key of its restaurant', () => {
    expect(dishKey(restaurantKey('Bún Bò Huế 14'), 'Bún Bò Đặc Biệt')).toBe('bun bo hue 14::bun bo dac biet');
    expect(dishKey(restaurantKey('Quán Ngon'), 'Phở bò')).toBe('quán ngon::pho bo');
    expect(dishKey(restaurantKey('Quận 1 Bistro'), 'Phở bò')).toBe('quan 1 bistro::pho bo');
  });

  it('keeps the same dish at two restaurants apart', () => {
    expect(dishKey(restaurantKey('Phở Hòa'), 'Phở bò')).not.toBe(dishKey(restaurantKey('Phở 24'), 'Phở bò'));
  });

  it('is empty until both the restaurant and the dish are known', () => {
    expect(dishKey('', 'Phở bò')).toBe('');
    expect(dishKey('pho hoa', ' ')).toBe('');
  });
});

describe('couldBePlate', () => {
  it('takes plates of any kind, whole or being typed', () => {
    for (const raw of ['', '5', '59H1-234.56', '59MĐ1-999.88', '00E000002', 'TM 12-34', '80-123-NG-45']) {
      expect(couldBePlate(raw), raw).toBe(true);
    }
  });

  it('refuses names', () => {
    for (const raw of ['Phở Cồ Huế', 'Phở 24', 'Pho 24', 'KFC', 'Quan 1', 'xe #1']) {
      expect(couldBePlate(raw), raw).toBe(false);
    }
  });
});

describe('emoji that carry hidden characters', () => {
  it('leave no trace in a restaurant, dish or folded name', () => {
    expect(restaurantKey('Cà phê Mộc \u2615\uFE0F')).toBe('ca phe moc');
    expect(restaurantKey('Phở Lý \u2764\uFE0F')).toBe(restaurantKey('Phở Lý'));
    expect(restaurantKey('Quán 1\uFE0F\u20E3')).toBe('quán 1');
    expect(dishKey('pho ly', 'Bạc xỉu \u2615\uFE0F')).toBe('pho ly::bac xiu');
    expect(foldName('Công viên Hoa \u2744\uFE0F')).toBe('cong vien hoa');
  });

  it('do not make a name on their own', () => {
    expect(restaurantKey('\u2615\uFE0F')).toBe('');
    expect(restaurantKey('\u{1F355}\u2744\uFE0F')).toBe('');
    expect(dishKey('pho ly', '\u2615\uFE0F')).toBe('');
  });

  it('are the only marks dropped: scripts that need combining marks keep them', () => {
    expect(foldName('กุ้ง')).toBe('กุ้ง'.normalize('NFD'));
  });
});
