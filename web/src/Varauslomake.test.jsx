import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Varauslomake from './Varauslomake.jsx';

const vastaus = (data, status) => ({ ok: status < 400, status, json: async () => data });

async function tayta(kayttaja, { varaaja = 'Testi Testinen', alku, loppu } = {}) {
  if (alku) {
    await kayttaja.clear(screen.getByLabelText(/alkaa/i));
    await kayttaja.type(screen.getByLabelText(/alkaa/i), alku);
  }
  if (loppu) {
    await kayttaja.clear(screen.getByLabelText(/paattyy/i));
    await kayttaja.type(screen.getByLabelText(/paattyy/i), loppu);
  }
  if (varaaja) {
    await kayttaja.type(screen.getByLabelText(/varaaja/i), varaaja);
  }
}

describe('Varauslomake', () => {
  it('ei laheta ilman varaajaa', async () => {
    const kayttaja = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<Varauslomake tila="A101" paiva="2026-10-20" />);

    await kayttaja.click(screen.getByRole('button', { name: /varaa/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/varaajan nimi/i);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('lahettaa varauksen ja kertoo onnistumisesta', async () => {
    const kayttaja = userEvent.setup();
    const fetch = vi.fn(async () => vastaus({ id: 'uusi' }, 201));
    vi.stubGlobal('fetch', fetch);
    const luotu = vi.fn();
    render(<Varauslomake tila="A101" paiva="2026-10-20" onLuotu={luotu} />);

    await tayta(kayttaja);
    await kayttaja.click(screen.getByRole('button', { name: /varaa/i }));

    expect(luotu).toHaveBeenCalledTimes(1);
    const runko = JSON.parse(fetch.mock.calls[0][1].body);
    expect(runko).toMatchObject({ tila: 'A101', alku: '2026-10-20T10:00', loppu: '2026-10-20T11:00', varaaja: 'Testi Testinen' });
  });
  it('nayttaa paallekkaiset ajat 409-vastauksesta', async () => {
    const kayttaja = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(async () => vastaus({
      virhe: 'Tila on jo varattu tuolle ajalle.',
      paallekkain: [{ alku: '2026-10-20T10:00', loppu: '2026-10-20T11:30' }],
    }, 409)));
    render(<Varauslomake tila="A101" paiva="2026-10-20" />);

    await tayta(kayttaja);
    await kayttaja.click(screen.getByRole('button', { name: /varaa/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('10:00-11:30');
  });

  it('nayttaa palvelimen virhelistan 400-vastauksesta', async () => {
    const kayttaja = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn(async () => vastaus({
      virhe: 'Varaus ei kelpaa.', virheet: ['Tila on varattavissa 08:00-16:00.'],
    }, 400)));
    render(<Varauslomake tila="A101" paiva="2026-10-20" />);

    await tayta(kayttaja);
    await kayttaja.click(screen.getByRole('button', { name: /varaa/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('08:00-16:00');
  });
  it('estaa toisen lahetyksen pyynnon aikana', async () => {
    const kayttaja = userEvent.setup();
    let vapauta;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((ok) => { vapauta = () => ok(vastaus({ id: 'x' }, 201)); })));
    render(<Varauslomake tila="A101" paiva="2026-10-20" />);

    await tayta(kayttaja);
    await kayttaja.click(screen.getByRole('button', { name: /varaa/i }));

    expect(screen.getByRole('button', { name: /tallennetaan/i })).toBeDisabled();
    vapauta();
    expect(await screen.findByRole('button', { name: /varaa/i })).toBeEnabled();
  });
});