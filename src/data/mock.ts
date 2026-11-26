/**
 * Built-in showcase catalog (sample artists, albums, playlists, and synced lyrics).
 * Custom artwork gradients and procedural CSS patterns are generated at runtime.
 */
import type { Album, Artist, Artwork, LyricLine, Playlist, Track } from '../types';

export const artists: Record<string, Artist> = {};
export const albums: Record<string, Album> = {};
export const tracks: Record<string, Track> = {};
export const playlists: Record<string, Playlist> = {};

const art = (
  colors: [string, string, string],
  pattern: Artwork['pattern'],
  extra: Partial<Artwork> = {},
): Artwork => ({ colors, pattern, ...extra });

/** Generate regularly spaced synced lyric lines (with slight natural pacing variation). */
function timed(lines: string[], start = 6, step = 4.6): LyricLine[] {
  let tcur = start;
  return lines.map((text, i) => {
    const line = { time: Math.round(tcur * 10) / 10, text };
    tcur += step + (i % 3 === 2 ? 1.2 : i % 2 ? -0.4 : 0.3);
    return line;
  });
}

function addArtist(id: string, name: string, genre: string, artwork: Artwork, bio?: string) {
  artists[id] = { id, name, genre, artwork, bio };
}

type TrackSpec = [title: string, duration: number, opts?: { explicit?: boolean; lyrics?: LyricLine[] }];

function addAlbum(
  id: string,
  title: string,
  artistId: string,
  year: number,
  genre: string,
  artwork: Artwork,
  specs: TrackSpec[],
  description?: string,
) {
  const artist = artists[artistId];
  const trackIds = specs.map(([trackTitle, duration, opts], i) => {
    const tid = `${id}-t${i + 1}`;
    tracks[tid] = {
      id: tid,
      title: trackTitle,
      artistId,
      artistName: artist.name,
      albumId: id,
      albumTitle: title,
      duration,
      artwork,
      trackNumber: i + 1,
      explicit: opts?.explicit,
      lyrics: opts?.lyrics,
    };
    return tid;
  });
  albums[id] = {
    id,
    title,
    artistId,
    artistName: artist.name,
    year,
    genre,
    artwork,
    description,
    trackIds,
    isSingle: specs.length <= 2,
  };
}

function addPlaylist(p: Playlist) {
  playlists[p.id] = p;
}

/* ------------------------------------------------------------------ */
/* Artists                                                             */
/* ------------------------------------------------------------------ */

addArtist('luna-vale', 'Luna Vale', 'Pop', art(['#ff9a9e', '#fad0c4', '#a18cd1'], 'mesh', { image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&auto=format&fit=crop&q=80' }),
  'Ethereal pop songwriter blending shimmering synths with unforgettable hooks.');
addArtist('midnight-owls', 'The Midnight Owls', 'Indie Rock', art(['#0f2027', '#2c5364', '#f7b733'], 'circle', { image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80' }),
  'Bristol-born indie quartet pairing raw guitars with late-night melancholy.');
addArtist('kairo', 'Kairo', 'Hip-Hop/Rap', art(['#141e30', '#e94057', '#f27121'], 'diagonal', { image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80' }),
  'Rapper and producer capturing urban stories over sharp, minimalist beats.');
addArtist('marta-sole', 'Marta Sole', 'Singer-Songwriter', art(['#c79081', '#dfa579', '#3b2f2f'], 'split', { image: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=600&auto=format&fit=crop&q=80' }),
  'Warm acoustic vocals and coastal stories told with quiet intimacy.');
addArtist('neon-harbor', 'Neon Harbor', 'Electronic', art(['#00f2fe', '#4facfe', '#7f00ff'], 'sunburst', { image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }),
  'Electronic duo merging melodic house, ambient textures, and neon-lit grooves.');
addArtist('elio-ferri', 'Elio Ferri', 'Jazz', art(['#232526', '#c9a227', '#414345'], 'rings', { image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=600&auto=format&fit=crop&q=80' }),
  'Saxophonist and composer bridging spiritual jazz and contemporary rhythms.');
addArtist('saffron-skies', 'Saffron Skies', 'Alternative', art(['#f6d365', '#fda085', '#355c7d'], 'waves', { image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=600&auto=format&fit=crop&q=80' }),
  'Alternative folk group built around three-part vocal harmonies.');
addArtist('jaye-okafor', 'Jaye Okafor', 'R&B/Soul', art(['#11998e', '#38ef7d', '#ee9ca7'], 'mesh', { image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=600&auto=format&fit=crop&q=80' }),
  'Modern R&B vocalist known for velvet production and effortless falsetto.');
addArtist('velvet-static', 'Velvet Static', 'Dream Pop', art(['#654ea3', '#eaafc8', '#1f1c2c'], 'stripes', { image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=600&auto=format&fit=crop&q=80' }),
  'Walls of lush reverb and hypnotic dream-pop melodies.');
addArtist('nora-lind', 'Nora Lind', 'Country', art(['#d38312', '#a83279', '#f9d423'], 'circle', { image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=600&auto=format&fit=crop&q=80' }),
  'Nordic-rooted Americana blending banjo, pedal steel, and open highways.');

// Popular artists with HD imagery
addArtist('lazza', 'Lazza', 'Hip-Hop/Rap', art(['#e52d27', '#b31217', '#111111'], 'diagonal', { image: 'https://cdn-images.dzcdn.net/images/artist/4f8c16c79e657f37d547017120e21732/500x500-000000-80-0-0.jpg' }),
  'Milanese rapper and classically trained pianist, renowned for chart-topping albums like Sirio and Locura.');
addArtist('sfera-ebbasta', 'Sfera Ebbasta', 'Trap/Hip-Hop', art(['#ff007f', '#7928ca', '#000000'], 'mesh', { image: 'https://cdn-images.dzcdn.net/images/artist/75f3017d20017de3a022b3c02293ac75/500x500-000000-80-0-0.jpg' }),
  'Pioneer of modern European trap and global chart mainstay.');
addArtist('geolier', 'Geolier', 'Hip-Hop/Rap', art(['#1e3c72', '#2a5298', '#0f2027'], 'circle', { image: 'https://cdn-images.dzcdn.net/images/artist/797851c7f80f9e118663e460d4525b36/500x500-000000-80-0-0.jpg' }),
  'Acclaimed rap voice bringing Neapolitan lyricism to mainstream stages and festival headliners.');
addArtist('marracash', 'Marracash', 'Hip-Hop/Rap', art(['#2c3e50', '#000000', '#bdc3c7'], 'stripes', { image: 'https://cdn-images.dzcdn.net/images/artist/1e89869c0db662b53cbecd2160db2021/500x500-000000-80-0-0.jpg' }),
  'Celebrated lyricist and cultural benchmark with acclaimed releases including Persona and Noi, loro, gli altri.');
addArtist('tedua', 'Tedua', 'Hip-Hop/Rap', art(['#e65c00', '#f9d423', '#200122'], 'sunburst', { image: 'https://cdn-images.dzcdn.net/images/artist/59ddc7d648291539a72737cee984af39/500x500-000000-80-0-0.jpg' }),
  'Distinctive narrative rapper behind the ambitious multi-platinum project La Divina Commedia.');
addArtist('annalisa', 'Annalisa', 'Pop', art(['#ff416c', '#ff4b2b', '#2e0854'], 'waves', { image: 'https://cdn-images.dzcdn.net/images/artist/8f252bcb095a6c5aa956d5c2ce1bf214/500x500-000000-80-0-0.jpg' }),
  'Contemporary pop powerhouse behind hits including Bellissima, Mon Amour, and Sinceramente.');
addArtist('coldplay', 'Coldplay', 'Pop/Rock', art(['#4facfe', '#00f2fe', '#000000'], 'rings', { image: 'https://cdn-images.dzcdn.net/images/artist/3087954bca22f306324912e5ac8375c3/500x500-000000-80-0-0.jpg' }),
  'One of the world’s best-selling stadium bands, celebrated for anthemic songwriting and towering live shows.');
addArtist('the-weeknd', 'The Weeknd', 'R&B/Pop', art(['#b20a2c', '#fffbd5', '#000000'], 'mesh', { image: 'https://cdn-images.dzcdn.net/images/artist/581693b4724a7fcfa754455101e13a44/500x500-000000-80-0-0.jpg' }),
  'Global superstar behind landmark records including After Hours, Blinding Lights, and Starboy.');
addArtist('billie-eilish', 'Billie Eilish', 'Alternative Pop', art(['#0052d4', '#4364f7', '#6fb1fc'], 'circle', { image: 'https://cdn-images.dzcdn.net/images/artist/8eab1a9a644889aabaca1e193e05f984/500x500-000000-80-0-0.jpg' }),
  'Multiple Academy Award and Grammy winner whose genre-defying production reshaped modern pop.');
addArtist('dua-lipa', 'Dua Lipa', 'Dance Pop', art(['#ff0084', '#33001b', '#00f2fe'], 'diagonal', { image: 'https://cdn-images.dzcdn.net/images/artist/877872aaf75694f11d53c318700ab2b5/500x500-000000-80-0-0.jpg' }),
  'British pop icon redefining modern dance-pop across Future Nostalgia and Radical Optimism.');

/* ------------------------------------------------------------------ */
/* Sample Demo Lyrics                                                  */
/* ------------------------------------------------------------------ */

const lyricsRedLights = timed([
  'Era tardi e la città dormiva',
  'Ti ho seguito senza guardare indietro',
  'Non sapevo che l’amore fosse così',
  'Ho corso dritta tra le luci rosse',
  'Ho corso dritta tra di loro',
  'Ho pensato di provarci ancora',
  'Per non spezzare quella sensazione',
  'Per avere ancora un po’ di te',
  'Ma il cielo cambia sempre colore',
  'E noi restiamo fermi sul confine',
  'Luci rosse, luci rosse',
  'Dimmi che domani è già qui',
  'Luci rosse, luci rosse',
  'Dimmi che non finisce così',
  '',
  'Le strade parlano piano',
  'Le finestre si accendono una a una',
  'E io ti cerco in ogni riflesso',
  'Luci rosse, luci rosse',
  'Dimmi che domani è già qui',
]);

const lyricsGlass = timed([
  'Glass houses on a paper street',
  'We built a summer out of heat',
  'Every word you never said',
  'Is echoing inside my head',
  'Hold on, hold on',
  'The night is young and so are we',
  'Hold on, hold on',
  'Until the morning sets us free',
  '',
  'Neon rivers in your eyes',
  'Painting colours on the skies',
  'If we fall we fall as one',
  'Chasing shadows, chasing sun',
  'Hold on, hold on',
  'The night is young and so are we',
  'Hold on, hold on',
  'Until the morning sets us free',
], 8, 5);

const lyricsSalt = timed([
  'Sale sulla pelle, settembre che arriva',
  'Le barche in porto e la radio accesa',
  'Mia madre canta piano in cucina',
  'E il mare entra dalla finestra',
  'Resta, resta ancora un po’',
  'Che il tempo qui si dimentica di noi',
  'Resta, resta ancora un po’',
  'Domani è lontano, lo sai',
  '',
  'Le biciclette contro il muro',
  'I nostri nomi incisi sul molo',
  'Ogni estate sembra l’ultima',
  'E invece torna sempre a casa',
  'Resta, resta ancora un po’',
  'Che il tempo qui si dimentica di noi',
], 10, 5.2);

const lyricsOrbit = timed([
  'Lost in orbit, counting stars',
  'Signal fading, near and far',
  'Call my name across the void',
  'Every silence, every noise',
  'We are falling into light',
  'We are falling into light',
  '',
  'Gravity can’t hold us down',
  'Weightless spinning round and round',
  'We are falling into light',
  'We are falling into light',
], 14, 6);

const lyricsSlowBurn = timed([
  'Slow burn, baby take your time',
  'Every word is a little line',
  'Written on the window pane',
  'Fogged up from the summer rain',
  'Don’t you rush, don’t you rush',
  'Let it simmer, let it glow',
  'Don’t you rush, don’t you rush',
  'Love is better when it’s slow',
  '',
  'Candle light and vinyl spins',
  'That’s the way the night begins',
  'Don’t you rush, don’t you rush',
  'Love is better when it’s slow',
], 7, 4.8);

/* ------------------------------------------------------------------ */
/* Albums                                                              */
/* ------------------------------------------------------------------ */

addAlbum('luci-rosse', 'Luci rosse', 'luna-vale', 2026, 'Pop',
  art(['#ff5f6d', '#ffc371', '#5f2c82'], 'mesh', { image: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Luci rosse', 208, { lyrics: lyricsRedLights }],
    ['Settembre', 195],
    ['Cuori di vetro', 221],
    ['Nuvole basse', 187],
    ['Fuoco lento', 240],
    ['Dove vanno i sogni', 203],
    ['Mille volte', 176],
    ['Ultima chiamata', 232],
  ],
  'Luna Vale’s third studio album blends warm analog synths with soaring late-night pop hooks.');

addAlbum('glass-houses', 'Glass Houses', 'midnight-owls', 2025, 'Indie Rock',
  art(['#1a2a6c', '#b21f1f', '#fdbb2d'], 'circle', { image: 'https://images.unsplash.com/photo-1513829596324-4bb2800c5efb?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Glass Houses', 226, { lyrics: lyricsGlass }],
    ['Paper Street', 198],
    ['Northern Line', 245],
    ['Static Hearts', 212],
    ['Afterglow', 263],
    ['Rooftops', 190],
    ['The Long Way Home', 301],
  ],
  'Sharp guitars and arena-ready choruses mark the Midnight Owls’ breakthrough record.');

addAlbum('cemento', 'Cemento', 'kairo', 2026, 'Hip-Hop/Rap',
  art(['#0f0c29', '#e94057', '#24243e'], 'diagonal', { image: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=600&auto=format&fit=crop&q=80', text: 'CEMENTO', textColor: '#ffffff' }),
  [
    ['Intro (Periferia)', 92, { explicit: true }],
    ['Cemento', 184, { explicit: true }],
    ['Fari spenti', 201, { explicit: true }],
    ['Notti bianche', 176],
    ['Sirene', 213, { explicit: true }],
    ['Lettera a mio fratello', 248],
    ['Outro', 120],
  ]);

addAlbum('sale', 'Sale', 'marta-sole', 2025, 'Singer-Songwriter',
  art(['#e6dada', '#c79081', '#274046'], 'split', { image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Sale', 236, { lyrics: lyricsSalt }],
    ['Il molo', 204],
    ['Lettere dal Sud', 251],
    ['Fichi d’India', 189],
    ['La radio accesa', 222],
    ['Ritorno', 267],
  ],
  'An intimate acoustic record recorded in a seaside house with the windows wide open.');

addAlbum('orbit', 'Orbit', 'neon-harbor', 2026, 'Electronic',
  art(['#00c6ff', '#0072ff', '#7f00ff'], 'sunburst', { image: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Orbit', 262, { lyrics: lyricsOrbit }],
    ['Signal', 305],
    ['Weightless', 284],
    ['Harbor Lights', 331],
    ['Nebula', 297],
  ]);

addAlbum('spiritual-motion', 'Spiritual Motion', 'elio-ferri', 2024, 'Jazz',
  art(['#1d1d1d', '#d4af37', '#5b4636'], 'rings', { image: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Prologue', 145],
    ['Spiritual Motion', 512],
    ['Fearless Movement', 438],
    ['Street Prophets', 396],
    ['Asha', 467],
    ['Coda', 210],
  ],
  'Six sweeping movements for saxophone, strings, and percussion.');

addAlbum('golden-hour', 'Golden Hour Fields', 'saffron-skies', 2025, 'Alternative',
  art(['#f6d365', '#fda085', '#2a5470'], 'waves', { image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Golden Hour', 218],
    ['Wildflowers', 203],
    ['Canyon Song', 245],
    ['Desert Rain', 231],
    ['Homeward', 199],
    ['Red Flags', 213],
  ]);

addAlbum('slow-burn', 'Slow Burn', 'jaye-okafor', 2026, 'R&B/Soul',
  art(['#134e5e', '#71b280', '#ee9ca7'], 'mesh', { image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Slow Burn', 224, { lyrics: lyricsSlowBurn }],
    ['Velvet', 197],
    ['Lost in Me', 209],
    ['Sunday Morning', 232],
    ['Honey', 186],
  ]);

addAlbum('reverie', 'Reverie', 'velvet-static', 2025, 'Dream Pop',
  art(['#654ea3', '#eaafc8', '#1f1c2c'], 'stripes', { image: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Reverie', 274],
    ['Pastel Haze', 241],
    ['Underwater', 289],
    ['Glow', 226],
    ['Soft Focus', 255],
  ]);

addAlbum('long-roads', 'Long Roads', 'nora-lind', 2026, 'Country',
  art(['#d38312', '#a83279', '#f9d423'], 'circle', { image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Long Roads', 214],
    ['Deeper Well', 236],
    ['Stockholm Rodeo', 198],
    ['Pedal Steel Prayer', 249],
    ['Cactus in the Snow', 207],
    ['Back Porch', 189],
  ]);

addAlbum('live-2026', 'Live at Harbor 2026', 'neon-harbor', 2026, 'Electronic',
  art(['#000000', '#ff0844', '#ffb199'], 'split', { image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80', text: 'LIVE', textColor: '#ffffff' }),
  [
    ['Intro (Live)', 98],
    ['Orbit (Live)', 312],
    ['Signal (Live)', 344],
    ['Harbor Lights (Live)', 389],
  ]);

addAlbum('acqua', 'Acqua (Single)', 'luna-vale', 2026, 'Pop',
  art(['#43cea2', '#185a9d', '#ffffff'], 'waves', { image: 'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?w=600&auto=format&fit=crop&q=80' }),
  [['Acqua', 199]]);

addAlbum('midnight-tapes', 'Midnight Tapes', 'kairo', 2024, 'Hip-Hop/Rap',
  art(['#232526', '#ff512f', '#dd2476'], 'stripes', { image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Midnight', 187, { explicit: true }],
    ['Tape 2', 201],
    ['Freestyle Ponte', 164, { explicit: true }],
    ['Alba', 219],
  ]);

addAlbum('blue-sessions', 'Blue Sessions', 'elio-ferri', 2026, 'Jazz',
  art(['#0b486b', '#3b8686', '#cff09e'], 'mesh', { image: 'https://images.unsplash.com/photo-1415201364774-f6f0bb35f28f?w=600&auto=format&fit=crop&q=80' }),
  [
    ['Blue Hour', 356],
    ['Monk’s Garden', 412],
    ['Rain on Brera', 389],
  ]);

// Chart albums with official covers (500x500)
addAlbum('sirio', 'SIRIO', 'lazza', 2022, 'Hip-Hop/Rap',
  art(['#e52d27', '#b31217', '#111111'], 'diagonal', { image: 'https://cdn-images.dzcdn.net/images/cover/c748c99417202bc8c323e705269849d9/500x500-000000-80-0-0.jpg' }),
  [
    ['Cenere', 208, { explicit: false }],
    ['Uscito di galera', 174, { explicit: true }],
    ['Molotov', 192, { explicit: false }],
    ['Panico (feat. Takagi & Ketra)', 183, { explicit: false }],
    ['Piove (feat. Sfera Ebbasta)', 204, { explicit: true }],
  ],
  'Multi-platinum breakthrough release that dominated album charts for over twenty weeks.');

addAlbum('x2vr', 'X2VR', 'sfera-ebbasta', 2023, 'Trap/Hip-Hop',
  art(['#ff007f', '#7928ca', '#000000'], 'mesh', { image: 'https://cdn-images.dzcdn.net/images/cover/005974b2ee76da784b1ac771b2b26394/500x500-000000-80-0-0.jpg' }),
  [
    ['Calcolatrici (feat. Geolier, Simba La Rue, Baby Gang)', 180, { explicit: true }],
    ['G63 (feat. Lazza, Shiva)', 187, { explicit: true }],
    ['VDLC', 168, { explicit: true }],
    ['Ciao Bella', 182, { explicit: true }],
    ['15 Piani (feat. Marracash)', 203, { explicit: true }],
  ],
  'The long-awaited follow-up to XDVR that shattered first-day streaming records.');

addAlbum('il-coraggio-dei-bambini', 'Il coraggio dei bambini', 'geolier', 2023, 'Hip-Hop/Rap',
  art(['#1e3c72', '#2a5298', '#0f2027'], 'circle', { image: 'https://cdn-images.dzcdn.net/images/cover/5429e172c302c2a76a0455fe0fcc5ea7/500x500-000000-80-0-0.jpg' }),
  [
    ['I P\' ME, TU P\' TE', 187, { explicit: false }],
    ['Come vuoi', 171, { explicit: false }],
    ['Money', 160, { explicit: true }],
    ['X CASO (feat. Sfera Ebbasta)', 214, { explicit: false }],
    ['Chiagne (feat. Lazza, Takagi & Ketra)', 166, { explicit: false }],
  ],
  'Multi-platinum chart-topping hip-hop album featuring collaborations across the scene.');

addAlbum('noi-loro-gli-altri', 'Noi, loro, gli altri', 'marracash', 2021, 'Hip-Hop/Rap',
  art(['#2c3e50', '#000000', '#bdc3c7'], 'stripes', { image: 'https://cdn-images.dzcdn.net/images/cover/88e5e8f32f0c449c01e32646a78866ce/500x500-000000-80-0-0.jpg' }),
  [
    ['CRAZY LOVE', 192, { explicit: false }],
    ['INFINITI NOI', 195, { explicit: false }],
    ['LAUREA AD HONOREM (feat. Calcutta)', 194, { explicit: false }],
    ['DUBBI', 234, { explicit: true }],
    ['NEMESI (feat. Blanco)', 175, { explicit: false }],
  ],
  'Award-winning hip-hop opus praised for its sharp songwriting and cinematic production.');

addAlbum('la-divina-commedia', 'La Divina Commedia', 'tedua', 2023, 'Hip-Hop/Rap',
  art(['#e65c00', '#f9d423', '#200122'], 'sunburst', { image: 'https://cdn-images.dzcdn.net/images/cover/a78a97f8dc8f5224f1ae06c133e5f524/500x500-000000-80-0-0.jpg' }),
  [
    ['Hoe (feat. Sfera Ebbasta)', 184, { explicit: true }],
    ['Red Light', 198, { explicit: false }],
    ['Malamente', 151, { explicit: false }],
    ['Parole vuote (feat. Capo Plaza)', 187, { explicit: false }],
    ['Angelo all\'inferno (feat. Salmo, Federica Abbate)', 208, { explicit: false }],
  ]);

addAlbum('vortice', 'E poi siamo finiti nel vortice', 'annalisa', 2023, 'Pop',
  art(['#ff416c', '#ff4b2b', '#2e0854'], 'waves', { image: 'https://cdn-images.dzcdn.net/images/cover/4788648807f73c65d379723fdfb26d63/500x500-000000-80-0-0.jpg' }),
  [
    ['Sinceramente', 215, { explicit: false }],
    ['Bellissima', 213, { explicit: false }],
    ['Mon Amour', 203, { explicit: false }],
    ['Ragazza Sola', 212, { explicit: false }],
    ['Euforia', 181, { explicit: false }],
  ]);

addAlbum('after-hours', 'After Hours', 'the-weeknd', 2020, 'R&B/Pop',
  art(['#b20a2c', '#fffbd5', '#000000'], 'mesh', { image: 'https://cdn-images.dzcdn.net/images/cover/f520bf0be2e3cfc476824e75d20a164a/500x500-000000-80-0-0.jpg' }),
  [
    ['Blinding Lights', 200, { explicit: false }],
    ['Save Your Tears', 215, { explicit: false }],
    ['In Your Eyes', 237, { explicit: false }],
    ['Heartless', 198, { explicit: true }],
    ['After Hours', 361, { explicit: false }],
  ]);

addAlbum('music-of-the-spheres', 'Music of the Spheres', 'coldplay', 2021, 'Pop/Rock',
  art(['#4facfe', '#00f2fe', '#000000'], 'rings', { image: 'https://cdn-images.dzcdn.net/images/cover/1abb9a47ab25986493537b08f00c57d3/500x500-000000-80-0-0.jpg' }),
  [
    ['My Universe (feat. BTS)', 228, { explicit: false }],
    ['Higher Power', 211, { explicit: false }],
    ['Let Somebody Go (feat. Selena Gomez)', 244, { explicit: false }],
    ['Humankind', 265, { explicit: false }],
    ['Coloratura', 617, { explicit: false }],
  ]);

addAlbum('hit-me-hard-and-soft', 'HIT ME HARD AND SOFT', 'billie-eilish', 2024, 'Alternative Pop',
  art(['#0052d4', '#4364f7', '#6fb1fc'], 'circle', { image: 'https://cdn-images.dzcdn.net/images/cover/5d284b31cb9ddeb1a0c79aede5a94e1c/500x500-000000-80-0-0.jpg' }),
  [
    ['BIRDS OF A FEATHER', 194, { explicit: false }],
    ['LUNCH', 179, { explicit: true }],
    ['CHIHIRO', 303, { explicit: false }],
    ['WILDFLOWER', 261, { explicit: false }],
    ['BLUE', 343, { explicit: false }],
  ]);

addAlbum('radical-optimism', 'Radical Optimism', 'dua-lipa', 2024, 'Dance Pop',
  art(['#ff0084', '#33001b', '#00f2fe'], 'diagonal', { image: 'https://cdn-images.dzcdn.net/images/cover/e77de425a3ba0c69f00e6525daec5738/500x500-000000-80-0-0.jpg' }),
  [
    ['Houdini', 185, { explicit: false }],
    ['Training Season', 209, { explicit: false }],
    ['Illusion', 188, { explicit: false }],
    ['These Walls', 217, { explicit: false }],
    ['Whatcha Doing', 198, { explicit: false }],
  ]);

/* ------------------------------------------------------------------ */
/* Playlists and Stations                                              */
/* ------------------------------------------------------------------ */

const T = (albumId: string, ...nums: number[]) => nums.map((n) => `${albumId}-t${n}`);

addPlaylist({
  id: 'new-music-mix',
  title: 'New Music Mix',
  curator: 'OpenTune',
  description: 'Fresh releases curated for you. Updated every Friday.',
  caption: 'Luna Vale, Kairo, Neon Harbor, Marta Sole, Jaye Okafor, Velvet Static, and more',
  artwork: art(['#ff2d55', '#ff8a8a', '#ffb3c1'], 'mesh', { image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80', text: 'New\nMusic', textColor: '#ffffff', badge: true }),
  trackIds: [...T('luci-rosse', 1, 3), ...T('cemento', 2), ...T('orbit', 1), ...T('sale', 1), ...T('slow-burn', 1, 2), ...T('reverie', 1), ...T('acqua', 1), ...T('long-roads', 2), ...T('sirio', 1), ...T('x2vr', 1)],
});

addPlaylist({
  id: 'songwriters',
  title: 'The Songwriters',
  curator: 'OpenTune Editorial',
  description: 'Voices and acoustic guitars: the finest stories in modern songwriting.',
  caption: 'Marta Sole: The Songwriters\nIntimate coastal stories told in acoustic clarity.',
  artwork: art(['#c9b8a8', '#8e735b', '#3b2f2f'], 'split', { image: 'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?w=600&auto=format&fit=crop&q=80', text: 'Songwriters', textColor: '#1d1d1f', badge: true }),
  trackIds: [...T('sale', 1, 2, 3, 5), ...T('golden-hour', 2, 6), ...T('long-roads', 1, 4)],
});

addPlaylist({
  id: 'elio-station',
  title: 'Elio Ferri & Similar Artists',
  curator: 'OpenTune',
  caption: 'Elio Ferri & Similar Artists\nStation',
  artwork: art(['#2b2b2b', '#9e9e9e', '#d4af37'], 'rings', { image: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?w=600&auto=format&fit=crop&q=80', badge: true }),
  trackIds: [...T('spiritual-motion', 2, 3, 4), ...T('blue-sessions', 1, 2, 3)],
  isStation: true,
});

addPlaylist({
  id: 'discovery',
  title: 'Discovery Station',
  curator: 'OpenTune',
  caption: 'Discovery Station',
  artwork: art(['#0cebeb', '#20e3b2', '#3a1c71'], 'sunburst', { image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80', badge: true }),
  trackIds: [...T('reverie', 2, 3), ...T('orbit', 2, 4), ...T('golden-hour', 1), ...T('glass-houses', 5), ...T('noi-loro-gli-altri', 1)],
  isStation: true,
});

addPlaylist({
  id: 'rnb-now',
  title: 'R&B Now',
  curator: 'OpenTune R&B',
  caption: 'R&B Now\nWith "Slow Burn", Jaye Okafor returns smoother than ever.',
  artwork: art(['#11998e', '#7bd3c4', '#f5a3c7'], 'mesh', { image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=600&auto=format&fit=crop&q=80', text: 'R&B\nNOW', textColor: '#fde2ef', badge: true }),
  trackIds: [...T('slow-burn', 1, 2, 3, 4, 5), ...T('cemento', 4), ...T('after-hours', 1, 2)],
});

addPlaylist({
  id: 'favorites-mix',
  title: 'Favorites Mix',
  curator: 'OpenTune',
  description: 'Tracks you love, alongside new discoveries tailored to your taste.',
  caption: 'The Midnight Owls, Luna Vale, Elio Ferri, and more',
  artwork: art(['#f12711', '#f5af19', '#ff6a88'], 'mesh', { image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&auto=format&fit=crop&q=80', text: 'Favorites\nMix', textColor: '#ffffff', badge: true }),
  trackIds: [...T('glass-houses', 1, 3), ...T('luci-rosse', 2), ...T('spiritual-motion', 3), ...T('long-roads', 2), ...T('sirio', 2)],
});

addPlaylist({
  id: 'chill-mix',
  title: 'Chill Mix',
  curator: 'OpenTune',
  description: 'Slow down. Laid-back tracks picked to help you unwind.',
  caption: 'Velvet Static, Neon Harbor, Saffron Skies, and more',
  artwork: art(['#4568dc', '#b06ab3', '#8fd3f4'], 'mesh', { image: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80', text: 'Chill\nMix', textColor: '#ffffff', badge: true }),
  trackIds: [...T('reverie', 1, 4, 5), ...T('orbit', 3), ...T('golden-hour', 5)],
});

addPlaylist({
  id: 'todays-hits',
  title: "Today's Hits",
  curator: 'OpenTune Pop',
  description: 'The biggest tracks streaming right now.',
  caption: "Today's Hits\nFrom Lazza and Sfera Ebbasta to Billie Eilish and Dua Lipa.",
  artwork: art(['#fc466b', '#3f5efb', '#ffffff'], 'diagonal', { image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&auto=format&fit=crop&q=80', text: "Today's\nHits", textColor: '#ffffff', badge: true }),
  trackIds: [...T('sirio', 1), ...T('x2vr', 1), ...T('il-coraggio-dei-bambini', 1), ...T('vortice', 1), ...T('hit-me-hard-and-soft', 1), ...T('radical-optimism', 1)],
});

addPlaylist({
  id: 'focus',
  title: 'Focus',
  curator: 'OpenTune',
  description: 'Instrumental soundscapes for deep work and study sessions.',
  caption: 'Focus\nWordless ambient and atmospheric electronics.',
  artwork: art(['#2c3e50', '#4ca1af', '#c4e0e5'], 'waves', { image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80', text: 'Focus', textColor: '#ffffff', badge: true }),
  trackIds: [...T('orbit', 2, 3, 5), ...T('blue-sessions', 1)],
});

// Live Radio Stations
addPlaylist({
  id: 'radio-1', title: 'OpenTune 1', curator: 'Live Radio', isStation: true,
  caption: 'OpenTune 1\nMusic culture and fresh premieres, 24/7.',
  artwork: art(['#fa2d48', '#ff6b81', '#2b0a12'], 'rings', { image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80', text: 'OT 1', textColor: '#ffffff', badge: true }),
  trackIds: [...T('luci-rosse', 1), ...T('cemento', 3), ...T('orbit', 1)],
});
addPlaylist({
  id: 'radio-hits', title: 'OpenTune Hits', curator: 'Live Radio', isStation: true,
  caption: 'OpenTune Hits\nModern chart-toppers and iconic favorites.',
  artwork: art(['#f7971e', '#ffd200', '#3d1d00'], 'rings', { image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80', text: 'HITS', textColor: '#3d1d00', badge: true }),
  trackIds: [...T('sirio', 1), ...T('after-hours', 1), ...T('music-of-the-spheres', 1)],
});
addPlaylist({
  id: 'radio-country', title: 'OpenTune Country', curator: 'Live Radio', isStation: true,
  caption: 'OpenTune Country\nOpen roads, guitars, and storytelling.',
  artwork: art(['#8e2de2', '#ff9966', '#fff1c1'], 'rings', { image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600&auto=format&fit=crop&q=80', text: 'COUNTRY', textColor: '#ffffff', badge: true }),
  trackIds: T('long-roads', 1, 2, 3),
});

/* ------------------------------------------------------------------ */
/* Browse Categories                                                   */
/* ------------------------------------------------------------------ */

export const categories: { id: string; title: string; colors: [string, string] }[] = [
  { id: 'pop', title: 'Pop', colors: ['#fc5c7d', '#6a82fb'] },
  { id: 'hiphop', title: 'Hip-Hop', colors: ['#f7971e', '#d4145a'] },
  { id: 'italiana', title: 'Italian Pop', colors: ['#11998e', '#38ef7d'] },
  { id: 'rock', title: 'Rock', colors: ['#cb2d3e', '#ef473a'] },
  { id: 'elettronica', title: 'Electronic', colors: ['#00c6ff', '#0072ff'] },
  { id: 'jazz', title: 'Jazz', colors: ['#c9a227', '#5b4636'] },
  { id: 'rnb', title: 'R&B', colors: ['#8e2de2', '#4a00e0'] },
  { id: 'relax', title: 'Chill', colors: ['#56ccf2', '#2f80ed'] },
  { id: 'allenamento', title: 'Workout', colors: ['#f12711', '#f5af19'] },
  { id: 'concentrazione', title: 'Focus', colors: ['#2c3e50', '#4ca1af'] },
  { id: 'country', title: 'Country', colors: ['#d38312', '#a83279'] },
  { id: 'spaziale', title: 'Spatial Audio', colors: ['#141e30', '#243b55'] },
];
