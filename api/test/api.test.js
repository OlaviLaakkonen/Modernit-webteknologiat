import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { luoSovellus } from '../src/app.js';

/* Jokainen testi saa oman kopion datasta, joten testit eivat riipu
   toisistaan eika oikeaan data-tiedostoon kosketa. */
let kansio;
let tiedosto;
let app;

beforeEach(async () => {
  kansio = await mkdtemp(join(tmpdir(), 'tilavaraus-'));
  tiedosto = join(kansio, 'varaukset.json');
  await copyFile(new URL('../data/varaukset.json', import.meta.url), tiedosto);
  app = luoSovellus({ tiedosto });
});

afterEach(async () => {
  await rm(kansio, { recursive: true, force: true });
});

const uusi = (muutokset = {}) => ({
  tila: 'A101', alku: '2026-10-20T12:00', loppu: '2026-10-20T13:00', varaaja: 'Testi Testinen', ...muutokset,
});

describe('GET', () => {
  it('listaa tilat', async () => {
    const vastaus = await request(app).get('/api/tilat');
    expect(vastaus.status).toBe(200);
    expect(vastaus.body.map((t) => t.id)).toContain('A101');
  });

  it('rajaa varaukset tilan ja paivan mukaan aikajarjestyksessa', async () => {
    const vastaus = await request(app).get('/api/varaukset?tila=A101&paiva=2026-10-20');
    expect(vastaus.status).toBe(200);
    expect(vastaus.body.map((v) => v.id)).toEqual(['v1', 'v2']);
  });

  it('palauttaa JSON-404:n tuntemattomaan osoitteeseen', async () => {
    const vastaus = await request(app).get('/api/eiole');
    expect(vastaus.status).toBe(404);
    expect(vastaus.body.virhe).toBeDefined();
  });
});

describe('POST /api/varaukset', () => {
  it('luo varauksen ja tallentaa sen tiedostoon', async () => {
    const vastaus = await request(app).post('/api/varaukset').send(uusi());
    expect(vastaus.status).toBe(201);
    expect(vastaus.body).toMatchObject({ tila: 'A101', varaaja: 'Testi Testinen' });

    const data = JSON.parse(await readFile(tiedosto, 'utf8'));
    expect(data.varaukset.some((v) => v.id === vastaus.body.id)).toBe(true);
  });

  it('palauttaa 409 paallekkaiselle varaukselle eika tallenna', async () => {
    const vastaus = await request(app).post('/api/varaukset')
      .send(uusi({ alku: '2026-10-20T09:00', loppu: '2026-10-20T10:30' }));
    expect(vastaus.status).toBe(409);
    expect(vastaus.body.paallekkain.map((v) => v.id)).toEqual(['v1', 'v2']);

    const data = JSON.parse(await readFile(tiedosto, 'utf8'));
    expect(data.varaukset).toHaveLength(4);
  });

  it('hyvaksyy edellista koskettavan varauksen', async () => {
    const vastaus = await request(app).post('/api/varaukset')
      .send(uusi({ alku: '2026-10-20T09:45', loppu: '2026-10-20T10:00' }));
    expect(vastaus.status).toBe(201);
  });

  it('palauttaa 400 ja virheet kelvottomalle varaukselle', async () => {
    const vastaus = await request(app).post('/api/varaukset').send(uusi({ varaaja: '' }));
    expect(vastaus.status).toBe(400);
    expect(vastaus.body.virheet).toContain('Varaajan nimi puuttuu.');
  });

  it('palauttaa 404 tuntemattomalle tilalle', async () => {
    const vastaus = await request(app).post('/api/varaukset').send(uusi({ tila: 'X999' }));
    expect(vastaus.status).toBe(404);
  });

  it('palauttaa 400 viallisesta JSONista', async () => {
    const vastaus = await request(app).post('/api/varaukset')
      .set('Content-Type', 'application/json').send('{"tila": ');
    expect(vastaus.status).toBe(400);
  });

  it('kaksi yhtaaikaista samaa varausta: vain toinen menee lapi', async () => {
    const [eka, toka] = await Promise.all([
      request(app).post('/api/varaukset').send(uusi()),
      request(app).post('/api/varaukset').send(uusi()),
    ]);
    expect([eka.status, toka.status].sort()).toEqual([201, 409]);
  });
});

describe('DELETE /api/varaukset/:id', () => {
  it('poistaa varauksen', async () => {
    expect((await request(app).delete('/api/varaukset/v1')).status).toBe(204);
    const loput = await request(app).get('/api/varaukset?tila=A101');
    expect(loput.body.map((v) => v.id)).toEqual(['v2']);
  });

  it('palauttaa 404 tuntemattomalle varaukselle', async () => {
    expect((await request(app).delete('/api/varaukset/eiole')).status).toBe(404);
  });
});