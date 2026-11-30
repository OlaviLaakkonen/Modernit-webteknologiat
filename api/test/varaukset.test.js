import { describe, expect, it } from 'vitest';
import { onPaallekkain, paallekkaiset, validoiVaraus } from '../src/varaukset.js';

const tila = { id: 'A101', aukeaa: '08:00', sulkeutuu: '16:00' };
const varaus = (alku, loppu, extra = {}) => ({
  tila: 'A101', alku: `2026-10-20T${alku}`, loppu: `2026-10-20T${loppu}`, varaaja: 'Testi', ...extra,
});

describe('onPaallekkain', () => {
  it.each([
    ['sama aika', ['10:00', '11:00'], ['10:00', '11:00'], true],
    ['osittain alusta', ['09:30', '10:30'], ['10:00', '11:00'], true],
    ['osittain lopusta', ['10:30', '11:30'], ['10:00', '11:00'], true],
    ['kokonaan sisalla', ['10:15', '10:45'], ['10:00', '11:00'], true],
    ['koskettaa alusta', ['09:00', '10:00'], ['10:00', '11:00'], false],
    ['koskettaa lopusta', ['11:00', '12:00'], ['10:00', '11:00'], false],
    ['kokonaan erillaan', ['13:00', '14:00'], ['10:00', '11:00'], false],
  ])('V1: %s', (_, [a1, a2], [b1, b2], odotettu) => {
    expect(onPaallekkain(varaus(a1, a2), varaus(b1, b2))).toBe(odotettu);
  });
});

describe('validoiVaraus', () => {
  it('kelvollinen varaus ei tuota virheita', () => {
    expect(validoiVaraus(varaus('10:00', '11:00'), tila)).toEqual([]);
  });

  it('V2: pelkat valilyonnit eivat kelpaa varaajaksi', () => {
    expect(validoiVaraus(varaus('10:00', '11:00', { varaaja: '  ' }), tila))
      .toContain('Varaajan nimi puuttuu.');
  });

  it('V3: torjuu vaaran aikamuodon', () => {
    expect(validoiVaraus({ ...varaus('10:00', '11:00'), alku: '20.10.2026 10:00' }, tila)).toHaveLength(1);
  });

  it('V5: torjuu kaanteisen ajan', () => {
    expect(validoiVaraus(varaus('11:00', '10:00'), tila)).toEqual(['Loppuajan pitaa olla alkuajan jalkeen.']);
  });

  it('V6: 14 minuuttia ei kelpaa', () => {
    expect(validoiVaraus(varaus('10:00', '10:14'), tila)).toEqual(['Lyhin varaus on 15 minuuttia.']);
  });

  it('V6: tasan 15 minuuttia kelpaa', () => {
    expect(validoiVaraus(varaus('10:00', '10:15'), tila)).toEqual([]);
  });

  it('V4: torjuu useamman paivan varauksen', () => {
    const yon_yli = { ...varaus('15:00', '16:00'), loppu: '2026-10-21T09:00' };
    expect(validoiVaraus(yon_yli, tila)).toContain('Varauksen pitaa alkaa ja paattya samana paivana.');
  });

  it.each([
    ['minuutti ennen aukeamista', '07:59', '09:00', false],
    ['tasan aukeamisesta', '08:00', '09:00', true],
    ['tasan sulkemiseen', '15:00', '16:00', true],
    ['minuutin yli sulkemisajan', '15:00', '16:01', false],
  ])('V7: %s', (_, alku, loppu, kelpaa) => {
    expect(validoiVaraus(varaus(alku, loppu), tila).length === 0).toBe(kelpaa);
  });
});

describe('paallekkaiset', () => {
  const olemassa = [
    varaus('10:00', '11:00', { id: 'a' }),
    varaus('12:00', '13:00', { id: 'b' }),
    { ...varaus('10:00', '11:00', { id: 'c' }), tila: 'A102' },
  ];

  it('V8: loytaa vain saman tilan paallekkaiset', () => {
    expect(paallekkaiset(varaus('10:30', '12:30'), olemassa).map((v) => v.id)).toEqual(['a', 'b']);
  });

  it('V8: palauttaa tyhjan listan kun vapaata', () => {
    expect(paallekkaiset(varaus('11:00', '12:00'), olemassa)).toEqual([]);
  });
});