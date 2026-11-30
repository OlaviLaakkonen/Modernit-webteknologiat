import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Varauskalenteri from './Varauskalenteri.jsx';

const TILAT = [
  { id: 'A101', nimi: 'Luokka A101', aukeaa: '08:00', sulkeutuu: '16:00' },
  { id: 'B201', nimi: 'Neuvotteluhuone B201', aukeaa: '07:00', sulkeutuu: '18:00' },
];

const vastaus = (data, status = 200) => ({
  ok: status < 400, status, json: async () => data,
});

/**
 * Korvaa fetchin pienella palvelimella, joka vastaa osoitteen mukaan.
 * Varaukset ovat muuttuvassa listassa, joten poisto nakyy seuraavassa haussa.
 */
function palvelin(varaukset) {
  const lista = [...varaukset];
  const fetch = vi.fn(async (osoite, asetukset = {}) => {
    if (osoite === '/api/tilat') return vastaus(TILAT);
    if (osoite.startsWith('/api/varaukset?')) {
      const haku = new URLSearchParams(osoite.split('?')[1]);
      return vastaus(lista.filter((v) => v.tila === haku.get('tila') && v.alku.startsWith(haku.get('paiva'))));
    }
    if (asetukset.method === 'DELETE') {
      const id = osoite.split('/').pop();
      lista.splice(lista.findIndex((v) => v.id === id), 1);
      return { ok: true, status: 204, json: async () => null };
    }
    return vastaus({ virhe: 'Ei loydy' }, 404);
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const V1 = { id: 'v1', tila: 'A101', alku: '2026-10-20T08:15', loppu: '2026-10-20T09:45', varaaja: 'Aalto', aihe: 'Ohjelmointi' };
const V2 = { id: 'v2', tila: 'B201', alku: '2026-10-20T12:00', loppu: '2026-10-20T13:00', varaaja: 'Kettu', aihe: 'Palaveri' };

describe('Varauskalenteri', () => {
  it('nayttaa lataustilan ja sitten paivan varaukset', async () => {
    palvelin([V1]);
    render(<Varauskalenteri alkupaiva="2026-10-20" />);

    expect(screen.getByText(/ladataan/i)).toBeInTheDocument();
    expect(await screen.findByText(/Ohjelmointi \(Aalto\)/)).toBeInTheDocument();
    expect(screen.getByText('08:15-09:45')).toBeInTheDocument();
  });
  it('kertoo kun varauksia ei ole', async () => {
    palvelin([]);
    render(<Varauskalenteri alkupaiva="2026-10-20" />);

    expect(await screen.findByText(/ei varauksia/i)).toBeInTheDocument();
  });
  it('vaihtaa tilaa valinnasta', async () => {
    const kayttaja = userEvent.setup();
    palvelin([V1, V2]);
    render(<Varauskalenteri alkupaiva="2026-10-20" />);

    await screen.findByText(/Ohjelmointi/);
    await kayttaja.selectOptions(screen.getByLabelText(/tila/i), 'B201');

    expect(await screen.findByText(/Palaveri \(Kettu\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Ohjelmointi/)).not.toBeInTheDocument();
  });
  it('poistaa varauksen ja paivittaa listan', async () => {
    const kayttaja = userEvent.setup();
    const fetch = palvelin([V1]);
    render(<Varauskalenteri alkupaiva="2026-10-20" />);

    await kayttaja.click(await screen.findByRole('button', { name: /poista/i }));

    expect(await screen.findByText(/ei varauksia/i)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/varaukset/v1', expect.objectContaining({ method: 'DELETE' }));
  });
  it('nayttaa palvelimen virheen', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => vastaus({ virhe: 'Palvelin on alhaalla.' }, 500)));
    render(<Varauskalenteri alkupaiva="2026-10-20" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Palvelin on alhaalla.');
  });
});