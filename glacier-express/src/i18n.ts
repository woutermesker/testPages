import type { L, Lang } from './data/pois';

export const LANGS: { id: Lang; label: string; speech: string }[] = [
  { id: 'en', label: 'English', speech: 'en-GB' },
  { id: 'de', label: 'Deutsch', speech: 'de-DE' },
  { id: 'fr', label: 'Français', speech: 'fr-FR' },
  { id: 'nl', label: 'Nederlands', speech: 'nl-NL' },
];

// [English, German, French, Dutch]
const S = {
  simulation: ['Simulation', 'Simulation', 'Simulation', 'Simulatie'],
  simNote: ['Simulated journey, not your real position', 'Simulierte Fahrt, nicht Ihre echte Position', 'Trajet simulé, pas votre position réelle', 'Gesimuleerde reis, niet uw echte positie'],
  liveGps: ['Live GPS', 'Live-GPS', 'GPS en direct', 'Live gps'],
  estimated: ['Estimated position', 'Geschätzte Position', 'Position estimée', 'Geschatte positie'],
  searching: ['Searching for GPS', 'GPS wird gesucht', 'Recherche GPS', 'Gps zoeken'],
  noSignal: ['No GPS signal', 'Kein GPS-Signal', 'Pas de signal GPS', 'Geen gps-signaal'],
  lowAccuracy: ['Low GPS accuracy', 'Geringe GPS-Genauigkeit', 'Faible précision GPS', 'Lage gps-nauwkeurigheid'],
  offRoute: ['Away from the route', 'Abseits der Strecke', 'Hors du parcours', 'Niet op de route'],
  offRouteNote: ['You are {d} from the line. The train is not synced to your position.', 'Sie sind {d} von der Strecke entfernt. Der Zug ist nicht mit Ihrer Position synchronisiert.', 'Vous êtes à {d} de la ligne. Le train n’est pas synchronisé avec votre position.', 'U bent {d} van de lijn. De trein is niet gesynchroniseerd met uw positie.'],
  denied: ['Location access denied', 'Standortzugriff verweigert', 'Accès à la position refusé', 'Locatietoegang geweigerd'],
  deniedNote: ['Allow location access for this site in your browser settings, then try again.', 'Erlauben Sie den Standortzugriff für diese Seite in den Browsereinstellungen und versuchen Sie es erneut.', 'Autorisez l’accès à la position pour ce site dans les réglages du navigateur, puis réessayez.', 'Sta locatietoegang voor deze site toe in de browserinstellingen en probeer het opnieuw.'],
  unsupported: ['Location not available here', 'Standort hier nicht verfügbar', 'Position indisponible ici', 'Locatie hier niet beschikbaar'],
  lastConfirmed: ['Last confirmed {t} ago', 'Zuletzt bestätigt vor {t}', 'Dernière confirmation il y a {t}', 'Laatst bevestigd {t} geleden'],
  estNote: ['No fresh GPS fix. Position is estimated from the last confirmed speed.', 'Kein aktuelles GPS-Signal. Die Position wird aus der letzten bestätigten Geschwindigkeit geschätzt.', 'Pas de signal GPS récent. Position estimée d’après la dernière vitesse confirmée.', 'Geen recente gps-fix. De positie is geschat op basis van de laatst bevestigde snelheid.'],
  inTunnel: ['In tunnel', 'Im Tunnel', 'En tunnel', 'In tunnel'],
  next: ['Next', 'Nächster Halt', 'Prochain', 'Volgende'],
  arrival: ['Arrival', 'Ankunft', 'Arrivée', 'Aankomst'],
  est: ['est.', 'ca.', 'est.', 'ca.'],
  mapStyle: ['Map', 'Karte', 'Carte', 'Kaart'],
  standard: ['Standard', 'Standard', 'Standard', 'Standaard'],
  topo: ['Topographic', 'Topografisch', 'Topographique', 'Topografisch'],
  satellite: ['Satellite', 'Satellit', 'Satellite', 'Satelliet'],
  terrain3d: ['3D terrain', '3D-Gelände', 'Relief 3D', '3D-terrein'],
  labels: ['Labels', 'Beschriftung', 'Étiquettes', 'Labels'],
  railInfra: ['Railway infrastructure', 'Bahninfrastruktur', 'Infrastructure ferroviaire', 'Spoorinfrastructuur'],
  exaggeration: ['Terrain exaggeration', 'Geländeüberhöhung', 'Exagération du relief', 'Terreinoverdrijving'],
  trainScale: ['Train scale', 'Zuggrösse', 'Échelle du train', 'Treinschaal'],
  enhanced: ['Enhanced', 'Vergrössert', 'Agrandie', 'Vergroot'],
  realistic: ['Realistic', 'Realistisch', 'Réaliste', 'Realistisch'],
  camera: ['Camera', 'Kamera', 'Caméra', 'Camera'],
  camHeli: ['Helicopter', 'Helikopter', 'Hélicoptère', 'Helikopter'],
  camFollow: ['Follow train', 'Zug folgen', 'Suivre le train', 'Trein volgen'],
  camCab: ['Driver’s view', 'Führerstand', 'Vue conducteur', 'Machinistenzicht'],
  camWindow: ['Window view', 'Fensterblick', 'Vue fenêtre', 'Raamzicht'],
  camTop: ['Top down', 'Von oben', 'Vue du dessus', 'Bovenaanzicht'],
  camFree: ['Free', 'Frei', 'Libre', 'Vrij'],
  camOrbit: ['Free, aimed at train', 'Frei, auf den Zug gerichtet', 'Libre, centré sur le train', 'Vrij, gericht op de trein'],
  orbitHint: ['Drag to circle the train, pinch or scroll to zoom.', 'Ziehen, um den Zug zu umkreisen; zum Zoomen zusammenziehen oder scrollen.', 'Glissez pour tourner autour du train ; pincez ou faites défiler pour zoomer.', 'Sleep om rond de trein te draaien; knijp of scroll om te zoomen.'],
  labelsBuiltIn: ['Built into the national map', 'In der Landeskarte enthalten', 'Intégrées à la carte nationale', 'Ingebouwd in de nationale kaart'],
  terrainOnly: ['Applies to 3D terrain', 'Gilt für 3D-Gelände', 'S’applique au relief 3D', 'Geldt voor 3D-terrein'],
  trackApprox: ['Approximate track', 'Ungefähres Gleis', 'Voie approximative', 'Benaderd spoor'],
  retry: ['Retry', 'Erneut', 'Réessayer', 'Opnieuw'],
  camFly: ['Cinematic flyover', 'Filmischer Überflug', 'Survol cinématique', 'Filmische vlucht'],
  orientation: ['Orientation', 'Ausrichtung', 'Orientation', 'Oriëntatie'],
  northUp: ['North up', 'Norden oben', 'Nord en haut', 'Noorden boven'],
  travelUp: ['Direction of travel', 'Fahrtrichtung', 'Sens de marche', 'Rijrichting'],
  windowSide: ['Window side', 'Fensterseite', 'Côté fenêtre', 'Raamkant'],
  left: ['Left', 'Links', 'Gauche', 'Links'],
  right: ['Right', 'Rechts', 'Droite', 'Rechts'],
  wholeRoute: ['Whole route', 'Ganze Strecke', 'Tout le parcours', 'Hele route'],
  recenter: ['Recenter', 'Zentrieren', 'Recentrer', 'Centreren'],
  fullscreen: ['Immersive', 'Vollbild', 'Immersif', 'Volledig scherm'],
  exit: ['Exit', 'Beenden', 'Quitter', 'Sluiten'],
  journey: ['Journey', 'Reise', 'Trajet', 'Reis'],
  highlights: ['Highlights', 'Höhepunkte', 'Points forts', 'Hoogtepunten'],
  explore: ['Explore', 'Entdecken', 'Explorer', 'Verkennen'],
  settings: ['Settings', 'Einstellungen', 'Réglages', 'Instellingen'],
  speed: ['Speed', 'Tempo', 'Vitesse', 'Snelheid'],
  altitude: ['Altitude', 'Höhe', 'Altitude', 'Hoogte'],
  max: ['Max', 'Max', 'Max', 'Max'],
  travelled: ['Travelled', 'Zurückgelegt', 'Parcouru', 'Afgelegd'],
  remaining: ['Remaining', 'Verbleibend', 'Restant', 'Resterend'],
  nextStation: ['Next station', 'Nächste Station', 'Prochaine gare', 'Volgend station'],
  nextHighlight: ['Next highlight', 'Nächster Höhepunkt', 'Prochain point fort', 'Volgend hoogtepunt'],
  gpsSignal: ['GPS signal', 'GPS-Signal', 'Signal GPS', 'Gps-signaal'],
  gps4: ['Excellent', 'Sehr gut', 'Excellent', 'Uitstekend'],
  gps3: ['Good', 'Gut', 'Bon', 'Goed'],
  gps2: ['Fair', 'Mässig', 'Moyen', 'Matig'],
  gps1: ['Poor', 'Schwach', 'Faible', 'Zwak'],
  gps0: ['Off', 'Aus', 'Inactif', 'Uit'],
  sunrise: ['Sunrise', 'Sonnenaufgang', 'Lever du soleil', 'Zonsopkomst'],
  sunset: ['Sunset', 'Sonnenuntergang', 'Coucher du soleil', 'Zonsondergang'],
  elevationProfile: ['Elevation profile', 'Höhenprofil', 'Profil altimétrique', 'Hoogteprofiel'],
  profileHint: ['Drag to inspect any section', 'Ziehen, um einen Abschnitt anzusehen', 'Glissez pour examiner un tronçon', 'Sleep om een traject te bekijken'],
  moveTrain: ['Move train here', 'Zug hierher setzen', 'Placer le train ici', 'Zet trein hier'],
  showOnMap: ['Show on map', 'Auf Karte zeigen', 'Voir sur la carte', 'Toon op kaart'],
  completed: ['completed', 'geschafft', 'accompli', 'voltooid'],
  profileEst: ['Track altitude between stations is interpolated.', 'Die Gleishöhe zwischen den Stationen ist interpoliert.', 'L’altitude de la voie entre les gares est interpolée.', 'De spoorhoogte tussen stations is geïnterpoleerd.'],
  startLive: ['Use live GPS', 'Live-GPS verwenden', 'Utiliser le GPS', 'Gebruik live gps'],
  stopLive: ['Back to simulation', 'Zurück zur Simulation', 'Retour à la simulation', 'Terug naar simulatie'],
  liveIntro: ['On the train? Follow your real position along the line.', 'Im Zug? Verfolgen Sie Ihre echte Position auf der Strecke.', 'À bord ? Suivez votre position réelle le long de la ligne.', 'In de trein? Volg uw echte positie langs de lijn.'],
  play: ['Play', 'Start', 'Lecture', 'Afspelen'],
  pause: ['Pause', 'Pause', 'Pause', 'Pauze'],
  restart: ['Restart', 'Neu starten', 'Recommencer', 'Opnieuw'],
  playback: ['Playback speed', 'Wiedergabetempo', 'Vitesse de lecture', 'Afspeelsnelheid'],
  direction: ['Direction', 'Richtung', 'Direction', 'Richting'],
  eastbound: ['Zermatt → St. Moritz', 'Zermatt → St. Moritz', 'Zermatt → St. Moritz', 'Zermatt → St. Moritz'],
  westbound: ['St. Moritz → Zermatt', 'St. Moritz → Zermatt', 'St. Moritz → Zermatt', 'St. Moritz → Zermatt'],
  stations: ['Stations', 'Stationen', 'Gares', 'Stations'],
  jumpHere: ['Jump here', 'Hierher springen', 'Aller ici', 'Spring hierheen'],
  cinematic: ['Cinematic replay', 'Filmische Wiedergabe', 'Relecture cinématique', 'Filmische weergave'],
  cinematicNote: ['Plays the whole journey with changing camera angles.', 'Spielt die ganze Reise mit wechselnden Kameraperspektiven ab.', 'Rejoue tout le trajet avec des angles de caméra variés.', 'Speelt de hele reis af met wisselende camerastandpunten.'],
  search: ['Search highlights', 'Höhepunkte suchen', 'Rechercher', 'Zoek hoogtepunten'],
  all: ['All', 'Alle', 'Tous', 'Alles'],
  scenic: ['Scenic', 'Landschaft', 'Paysages', 'Landschap'],
  photo: ['Photo', 'Foto', 'Photo', 'Foto'],
  engineering: ['Engineering', 'Technik', 'Ingénierie', 'Techniek'],
  favourites: ['Favourites', 'Favoriten', 'Favoris', 'Favorieten'],
  fromTrain: ['Visible from the train', 'Vom Zug aus sichtbar', 'Visible depuis le train', 'Zichtbaar vanuit de trein'],
  nearby: ['Nearby attraction', 'Sehenswürdigkeit in der Nähe', 'Attraction à proximité', 'Bezienswaardigheid in de buurt'],
  passed: ['passed', 'vorbei', 'passé', 'voorbij'],
  leftSide: ['Left side', 'Linke Seite', 'Côté gauche', 'Linkerkant'],
  rightSide: ['Right side', 'Rechte Seite', 'Côté droit', 'Rechterkant'],
  sideOfTravel: ['in the direction of travel', 'in Fahrtrichtung', 'dans le sens de la marche', 'in de rijrichting'],
  sideOfficial: ['Glacier Express tip', 'Tipp des Glacier Express', 'Conseil du Glacier Express', 'Tip van de Glacier Express'],
  sideTravellers: ['Traveller reports, not officially confirmed', 'Reiseberichte, nicht offiziell bestätigt', 'Récits de voyageurs, non confirmé officiellement', 'Reizigersverslagen, niet officieel bevestigd'],
  history: ['History', 'Geschichte', 'Histoire', 'Geschiedenis'],
  photoTip: ['Photo tip', 'Fototipp', 'Conseil photo', 'Fototip'],
  visibility: ['Visibility', 'Sichtbarkeit', 'Visibilité', 'Zichtbaarheid'],
  coordinates: ['Coordinates', 'Koordinaten', 'Coordonnées', 'Coördinaten'],
  elevation: ['Elevation', 'Höhe', 'Altitude', 'Hoogte'],
  fromTrainDist: ['From the train', 'Vom Zug', 'Depuis le train', 'Vanaf de trein'],
  timeTo: ['Time to arrival', 'Zeit bis Ankunft', 'Temps restant', 'Tijd tot aankomst'],
  moreInfo: ['More on Wikipedia', 'Mehr auf Wikipedia', 'Plus sur Wikipédia', 'Meer op Wikipedia'],
  share: ['Share', 'Teilen', 'Partager', 'Delen'],
  copied: ['Link copied', 'Link kopiert', 'Lien copié', 'Link gekopieerd'],
  listen: ['Listen', 'Anhören', 'Écouter', 'Luister'],
  stop: ['Stop', 'Stopp', 'Arrêter', 'Stop'],
  favourite: ['Favourite', 'Favorit', 'Favori', 'Favoriet'],
  photoBy: ['Photo', 'Foto', 'Photo', 'Foto'],
  noPhoto: ['Photo unavailable while offline', 'Foto offline nicht verfügbar', 'Photo indisponible hors ligne', 'Foto offline niet beschikbaar'],
  englishOnly: ['Background text is available in English.', 'Hintergrundtexte sind auf Englisch verfügbar.', 'Les textes de fond sont disponibles en anglais.', 'Achtergrondteksten zijn beschikbaar in het Engels.'],
  comingUp: ['Coming up', 'Demnächst', 'Bientôt', 'Zo meteen'],
  noResults: ['No highlights match', 'Keine Treffer', 'Aucun résultat', 'Geen resultaten'],
  language: ['Language', 'Sprache', 'Langue', 'Taal'],
  units: ['Units', 'Einheiten', 'Unités', 'Eenheden'],
  metric: ['Metric', 'Metrisch', 'Métrique', 'Metrisch'],
  imperial: ['Imperial', 'Imperial', 'Impérial', 'Imperiaal'],
  battery: ['Battery saver', 'Akku sparen', 'Économie de batterie', 'Batterijbesparing'],
  batteryNote: ['Lower frame rate and resolution, coarser GPS, screen may sleep.', 'Niedrigere Bildrate und Auflösung, gröberes GPS, Bildschirm darf ausgehen.', 'Fréquence et résolution réduites, GPS moins précis, l’écran peut s’éteindre.', 'Lagere framerate en resolutie, grover gps, scherm mag uitgaan.'],
  audio: ['Audio guide', 'Audioguide', 'Audioguide', 'Audiogids'],
  audioNote: ['Read highlights aloud as the train approaches.', 'Höhepunkte bei der Annäherung vorlesen.', 'Lire les points forts à l’approche du train.', 'Lees hoogtepunten voor als de trein nadert.'],
  notifications: ['Notifications', 'Mitteilungen', 'Notifications', 'Meldingen'],
  notifyNote: ['Notify me shortly before each highlight.', 'Kurz vor jedem Höhepunkt benachrichtigen.', 'Me prévenir peu avant chaque point fort.', 'Meld kort voor elk hoogtepunt.'],
  notifyBlocked: ['Notifications are blocked or not supported in this browser.', 'Mitteilungen sind in diesem Browser blockiert oder nicht unterstützt.', 'Les notifications sont bloquées ou non prises en charge par ce navigateur.', 'Meldingen zijn geblokkeerd of worden niet ondersteund in deze browser.'],
  offline: ['Offline maps', 'Offline-Karten', 'Cartes hors ligne', 'Offline kaarten'],
  offlineNote: ['Saves the swisstopo map along the line on this device (about 15 MB).', 'Speichert die swisstopo-Karte entlang der Strecke auf diesem Gerät (rund 15 MB).', 'Enregistre la carte swisstopo le long de la ligne sur cet appareil (environ 15 Mo).', 'Slaat de swisstopo-kaart langs de lijn op dit apparaat op (ongeveer 15 MB).'],
  download: ['Download', 'Herunterladen', 'Télécharger', 'Downloaden'],
  saving: ['Saving {p}%', 'Speichern {p}%', 'Enregistrement {p}%', 'Opslaan {p}%'],
  saved: ['Saved {n} tiles', '{n} Kacheln gespeichert', '{n} tuiles enregistrées', '{n} tegels opgeslagen'],
  offlineNeedsSw: ['Offline saving works once the app is installed or served over HTTPS.', 'Offline-Speichern funktioniert, sobald die App installiert ist oder über HTTPS läuft.', 'L’enregistrement hors ligne fonctionne une fois l’app installée ou servie en HTTPS.', 'Offline opslaan werkt zodra de app is geïnstalleerd of via HTTPS draait.'],
  install: ['Install app', 'App installieren', 'Installer l’app', 'App installeren'],
  installIos: ['On iPhone or iPad: tap Share, then “Add to Home Screen”.', 'Auf iPhone oder iPad: Teilen antippen, dann «Zum Home-Bildschirm».', 'Sur iPhone ou iPad : touchez Partager, puis « Sur l’écran d’accueil ».', 'Op iPhone of iPad: tik op Deel en dan op “Zet op beginscherm”.'],
  installed: ['Installed', 'Installiert', 'Installée', 'Geïnstalleerd'],
  track: ['Track geometry', 'Gleisgeometrie', 'Géométrie de la voie', 'Spoorgeometrie'],
  trackOsm: ['OpenStreetMap track loaded ({km} km).', 'OpenStreetMap-Gleis geladen ({km} km).', 'Voie OpenStreetMap chargée ({km} km).', 'OpenStreetMap-spoor geladen ({km} km).'],
  trackBundled: ['Approximate built-in track. Exact geometry loads from OpenStreetMap when online.', 'Angenähertes eingebautes Gleis. Die genaue Geometrie wird online von OpenStreetMap geladen.', 'Tracé intégré approximatif. La géométrie exacte se charge depuis OpenStreetMap en ligne.', 'Benaderd ingebouwd spoor. De exacte geometrie wordt online van OpenStreetMap geladen.'],
  trackLoading: ['Loading exact track from OpenStreetMap…', 'Genaues Gleis wird von OpenStreetMap geladen…', 'Chargement de la voie exacte depuis OpenStreetMap…', 'Exact spoor laden van OpenStreetMap…'],
  trackFailed: ['Could not load the exact track. Using the approximate one.', 'Genaues Gleis konnte nicht geladen werden. Es wird das angenäherte verwendet.', 'Impossible de charger la voie exacte. Tracé approximatif utilisé.', 'Exact spoor kon niet worden geladen. Het benaderde spoor wordt gebruikt.'],
  reload: ['Reload', 'Neu laden', 'Recharger', 'Opnieuw laden'],
  privacy: ['Privacy', 'Datenschutz', 'Confidentialité', 'Privacy'],
  privacyNote: ['Your location is processed only on this device. No location history is stored or sent anywhere.', 'Ihr Standort wird nur auf diesem Gerät verarbeitet. Es wird kein Standortverlauf gespeichert oder übertragen.', 'Votre position est traitée uniquement sur cet appareil. Aucun historique n’est enregistré ni transmis.', 'Uw locatie wordt alleen op dit apparaat verwerkt. Er wordt geen locatiegeschiedenis opgeslagen of verzonden.'],
  sources: ['Data sources', 'Datenquellen', 'Sources de données', 'Gegevensbronnen'],
  keepAwake: ['Keep screen on', 'Bildschirm anlassen', 'Garder l’écran allumé', 'Scherm aan houden'],
  tilesDown: ['Map tiles unavailable. Showing the route only.', 'Kartenkacheln nicht verfügbar. Nur die Strecke wird gezeigt.', 'Tuiles indisponibles. Seul le parcours est affiché.', 'Kaarttegels niet beschikbaar. Alleen de route wordt getoond.'],
  typicalTimes: ['Times follow a typical timetable and are estimates.', 'Die Zeiten folgen einem typischen Fahrplan und sind Schätzungen.', 'Les horaires suivent une grille type et sont des estimations.', 'Tijden volgen een typische dienstregeling en zijn schattingen.'],
  nearestLandmark: ['Nearest landmark', 'Nächste Sehenswürdigkeit', 'Point d’intérêt le plus proche', 'Dichtstbijzijnde bezienswaardigheid'],
  offlineFailed: ['Could not save the map tiles. Check your connection and try again.', 'Die Kartenkacheln konnten nicht gespeichert werden. Verbindung prüfen und erneut versuchen.', 'Impossible d’enregistrer les tuiles. Vérifiez la connexion et réessayez.', 'De kaarttegels konden niet worden opgeslagen. Controleer de verbinding en probeer opnieuw.'],
  heading: ['Heading', 'Kurs', 'Cap', 'Koers'],
  audioOn: ['Audio guide on.', 'Audioguide eingeschaltet.', 'Audioguide activé.', 'Audiogids ingeschakeld.'],
  updatedAgo: ['Updated {t} ago', 'Aktualisiert vor {t}', 'Mis à jour il y a {t}', '{t} geleden bijgewerkt'],
  here: ['here', 'hier', 'ici', 'hier'],
  ahead: ['ahead', 'voraus', 'devant', 'verderop'],
  reversal: ['Train reverses at Chur: left and right swap.', 'Der Zug wendet in Chur: links und rechts tauschen.', 'Le train rebrousse à Coire : gauche et droite s’inversent.', 'De trein keert in Chur: links en rechts wisselen.'],
} satisfies Record<string, [string, string, string, string]>;

export type Key = keyof typeof S;
const IDX: Record<Lang, number> = { en: 0, de: 1, fr: 2, nl: 3 };

export function tr(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s: string = S[key][IDX[lang]];
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', String(vars[k]));
  return s;
}

export function loc(lang: Lang, text: L): string {
  return text[lang] ?? text.en;
}

export function detectLang(): Lang {
  const n = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2).toLowerCase();
  return (['en', 'de', 'fr', 'nl'] as Lang[]).includes(n as Lang) ? (n as Lang) : 'en';
}

export interface Fmt {
  dist: (km: number) => string;
  speed: (kmh: number) => number;
  speedUnit: string;
  alt: (m: number) => string;
  dur: (min: number) => string;
  ago: (sec: number) => string;
}

export function formatters(units: 'metric' | 'imperial'): Fmt {
  const imp = units === 'imperial';
  return {
    dist: (km) => {
      if (!isFinite(km)) return '–';
      if (imp) {
        const mi = km * 0.621371;
        return mi < 0.2 ? `${Math.round(mi * 5280)} ft` : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
      }
      return km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
    },
    speed: (kmh) => Math.round(imp ? kmh * 0.621371 : kmh),
    speedUnit: imp ? 'mph' : 'km/h',
    alt: (m) => (isFinite(m) ? (imp ? `${Math.round(m * 3.28084).toLocaleString('en')} ft` : `${Math.round(m).toLocaleString('en')} m`) : '–'),
    ago: (sec) => (sec < 90 ? `${Math.max(0, Math.round(sec))} s` : `${Math.round(sec / 60)} min`),
    dur: (min) => {
      if (!isFinite(min)) return '–';
      const m = Math.max(0, Math.round(min));
      return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
    },
  };
}
