1. Mikä vaatimus ei toteutunut?
Vaatimus V7 (aukioloaika) ei toteutunut oikein. Varauksen piti saada päättyä täsmälleen tilan sulkemisaikaan klo 16:00. Alkuperäinen koodi hylkäsi tällaisen varauksen virheellisesti.

2. Mikä rivi oli väärin ja miksi?
Tiedostossa src/varaukset.js oli seuraava vertailu:

js
kello(loppu) >= tila.sulkeutuu
Vertailu >= hylkäsi myös varauksen, joka päättyi täsmälleen sulkemisaikaan 16:00.

Oikea vertailu on >, koska vain sulkemisajan ylittävät varaukset pitää hylätä.

3. Miksi korjaus on oikein?
Korjasin vertailun muotoon:

js
kello(loppu) > tila.sulkeutuu
Korjaus vastaa V7-vaatimusta: varaus saa alkaa täsmälleen klo 08:00 ja päättyä täsmälleen klo 16:00, mutta aukioloajan ulkopuolelle menevät varaukset hylätään.

V7-testin neljä tapausta tarkistavat molemmat rajat:

07:59–09:00: hylätään
08:00–09:00: hyväksytään
15:00–16:00: hyväksytään
15:00–16:01: hylätään
Kaikki testit menevät korjauksen jälkeen läpi.