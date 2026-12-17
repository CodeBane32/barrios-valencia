import { citiesByName, cityTitle, countryModeDefaults } from './cities';
import { countryNames } from './country-maps';
import { createNeighborhoodMap, QUESTION_OVERVIEW_SCALE } from './map';
import type { CityData, CountryId, GameMode } from './types';
import { groupNeighborhoods } from './zones';
import './game.css';

interface Neighborhood {
  id: string;
  nombre: string;
}

interface Mistake {
  expected: Neighborhood;
  selected: Neighborhood;
}

interface Round {
  questions: Neighborhood[];
  answers: number;
  correctIds: Set<string>;
  mistakes: Mistake[];
  startedAt: number;
  stoppedAt: number | null;
}

interface GameOptions {
  confirmAnswers: boolean;
}

export type MapPicker = 'country' | 'mode' | 'city';

const modeLabels: Record<GameMode, string> = {
  regiones: 'Regiones',
  provincias: 'Provincias',
  municipios: 'Pueblos y municipios',
  barrios: 'Barrios',
};

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function formatTime(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const minutesText = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secondsText = String(seconds % 60).padStart(2, '0');
  return `${minutesText}:${secondsText}`;
}

export function mountGame(root: HTMLElement, cityData: CityData, options: GameOptions, onCityChange: (id: string, focus: MapPicker) => void): () => void {
  const { city, neighborhoods: data } = cityData;
  const singular = city.units?.singular ?? 'barrio';
  const plural = city.units?.plural ?? 'barrios';
  const feminine = city.units?.feminine === true;
  const country = city.administrative?.country ?? 'espana';
  const mode = city.administrative?.level ?? (city.municipalities ? 'municipios' : 'barrios');
  const pluralHeading = plural[0].toUpperCase() + plural.slice(1);
  const countText = (count: number): string => `${count} ${count === 1 ? singular : plural}`;
  const neighborhoods = data.features.map((feature) => feature.properties);
  const neighborhoodsById = new Map(neighborhoods.map((neighborhood) => [neighborhood.id, neighborhood]));
  const zones = groupNeighborhoods(data, city.zoneCut, city.islandGroups).filter(({ neighborhoodIds }) => neighborhoodIds.size);
  const mapOptions = (maps: typeof citiesByName): string => maps.map(({ id, name }) =>
    `<option value="${id}"${id === city.id ? ' selected' : ''}>${name}</option>`).join('');
  const administrativeMaps = citiesByName.filter(({ administrative }) => administrative?.country === country && administrative.level === mode);
  const mapPickerOptions = {
    regiones: mapOptions(administrativeMaps),
    provincias: `${mapOptions(administrativeMaps.filter(({ administrative }) => !administrative?.regionCode))}
      <optgroup label="${country === 'espana' ? 'Por comunidad autónoma' : 'Por región'}">${mapOptions(administrativeMaps.filter(({ administrative }) => administrative?.regionCode))}</optgroup>`,
    municipios: `<optgroup label="Comunidades autónomas">${mapOptions(citiesByName.filter(({ municipalities }) => municipalities?.scope === 'community'))}</optgroup>
      <optgroup label="Provincias">${mapOptions(citiesByName.filter(({ municipalities }) => municipalities?.scope === 'province'))}</optgroup>`,
    barrios: mapOptions(citiesByName.filter(({ municipalities, administrative }) => !municipalities && !administrative)),
  }[mode];
  const mapPickerLabel = { regiones: 'Mapa', provincias: 'Ámbito de la partida', municipios: 'Comunidad o provincia', barrios: 'Ciudad' }[mode];

  root.innerHTML = `
    <main class="neighborhood-game" data-screen="intro">
      <header class="game-header">
        <h1>${cityTitle(city)}</h1>
        <p>Aprende a localizar ${feminine ? 'las' : 'los'} ${plural} en el mapa, ${feminine ? 'una a una' : 'uno a uno'}.</p>
      </header>

      <div class="game-layout">
        <section class="game-panel" aria-label="Partida">
          <section class="game-view intro-view">
            <div class="intro-copy">
              <h2 tabindex="-1">¿Dónde está cada ${singular}?</h2>
              <p>${city.units?.description ?? 'Elige las zonas de la partida y localiza sus barrios en el mapa.'}</p>
            </div>
            <div class="setup-controls">
              <label class="city-picker">País
                <select name="country">
                  ${Object.entries(countryNames).map(([id, name]) => `<option value="${id}"${id === country ? ' selected' : ''}>${name}</option>`).join('')}
                </select>
              </label>
              <label class="city-picker">Modalidad
                <select name="mode">
                  ${Object.entries(modeLabels).filter(([id]) => countryModeDefaults[country][id as GameMode])
                    .map(([id, name]) => `<option value="${id}"${id === mode ? ' selected' : ''}>${name}</option>`).join('')}
                </select>
              </label>
              <label class="city-picker"${mode === 'regiones' ? ' hidden' : ''}>${mapPickerLabel}
                <select name="city">
                  ${mapPickerOptions}
                </select>
              </label>
              <fieldset class="zone-picker"${zones.length > 1 ? '' : ' hidden'}>
                <legend>${city.islandGroups ? 'Islas de la partida' : 'Zonas de juego'}</legend>
                <div class="zone-grid">
                  ${zones.map(({ id, label, neighborhoodIds }) => `
                    <label class="zone-option">
                      <input type="checkbox" name="zone" value="${id}" checked>
                      <span>${label}<small>${countText(neighborhoodIds.size)}</small></span>
                    </label>
                  `).join('')}
                </div>
              </fieldset>
              <label class="zone-option confirm-option">
                <input type="checkbox" name="confirm-answer"${options.confirmAnswers ? ' checked' : ''}>
                Confirmar antes de responder
              </label>
            </div>
            <div class="intro-actions">
              <p class="zone-summary" role="status"></p>
              <button class="game-button" data-action="start" type="button">Empezar partida</button>
            </div>
          </section>

          <section class="game-view round-view" hidden>
            <div class="round-meta">
              <span data-role="progress-text"></span>
              <span class="round-time"><span class="visually-hidden">Tiempo transcurrido </span><span data-role="clock">00:00</span></span>
            </div>
            <progress class="round-progress" aria-label="Preguntas respondidas" value="0" max="1"></progress>
            <div class="round-prompt">
              <p class="game-label">Localiza ${feminine ? 'esta' : 'este'} ${singular}</p>
              <h2 data-role="question" tabindex="-1" aria-live="polite" aria-atomic="true"></h2>
            </div>
            <div class="round-status" role="status" aria-atomic="true"></div>
            <div class="round-confirmation" role="group" aria-label="Selección pendiente" hidden>
              <p class="confirmation-selection" role="status" aria-atomic="true"></p>
              <button class="game-button secondary-button" data-action="cancel-answer" type="button">Cancelar</button>
              <button class="game-button" data-action="confirm-answer" type="button">Confirmar</button>
            </div>
            <button class="game-button secondary-button finish-button" data-action="finish" type="button">Terminar partida</button>
          </section>

          <section class="game-view results-view" hidden>
            <h2 tabindex="-1">Resultados</h2>
            <dl class="round-summary">
              <div><dt>Aciertos</dt><dd data-role="correct"></dd></div>
              <div><dt>Errores</dt><dd data-role="incorrect"></dd></div>
              <div><dt>Pendientes</dt><dd data-role="pending"></dd></div>
              <div><dt>Tiempo</dt><dd data-role="final-time"></dd></div>
            </dl>
            <div class="results-mistakes" hidden>
              <h3>${city.units ? 'Errores de la partida' : 'Barrios fallados'}</h3>
              <ol class="mistake-list" tabindex="0"></ol>
            </div>
            <div class="results-actions">
              <button class="game-button" data-action="restart" type="button">Nueva partida</button>
              <button class="game-button secondary-button" data-action="review" type="button" hidden>Repasar errores</button>
              <button class="game-button secondary-button" data-action="settings" type="button">${city.islandGroups ? 'Cambiar mapa o islas' : 'Cambiar mapa o zonas'}</button>
            </div>
          </section>
        </section>

        <section class="cartography" aria-labelledby="map-heading">
          <header class="map-header">
            <h2 id="map-heading">Mapa de ${plural}</h2>
            <div class="map-header-actions">
              <span data-role="map-count"></span>
              <button class="map-fullscreen-button" data-action="fullscreen" type="button"
                      aria-label="Pantalla completa" title="Pantalla completa">
                <span aria-hidden="true"></span>
              </button>
            </div>
          </header>
          <div class="game-map" id="neighborhood-map"></div>
          <footer class="map-footer">
            <div class="map-legend" aria-label="Colores de corrección">
              <span class="legend-correct">Acierto</span>
              <span class="legend-incorrect">${pluralHeading} ${feminine ? 'reveladas' : 'revelados'}</span>
            </div>
            <span class="map-sources">
              ${city.attribution.map(({ href, label }) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`).join(' · ')}
            </span>
          </footer>
        </section>
      </div>
    </main>
  `;

  function element<E extends HTMLElement>(selector: string): E {
    return root.querySelector<E>(selector)!;
  }

  const game = element('.neighborhood-game');
  const introView = element('.intro-view');
  const roundView = element('.round-view');
  const resultsView = element('.results-view');
  const progressText = element('[data-role="progress-text"]');
  const roundProgress = element<HTMLProgressElement>('.round-progress');
  const clock = element('[data-role="clock"]');
  const question = element('[data-role="question"]');
  const feedback = element('.round-status');
  const confirmation = element('.round-confirmation');
  const confirmationSelection = element('.confirmation-selection');
  const resultsHeading = element('.results-view h2');
  const correctCount = element('[data-role="correct"]');
  const incorrectCount = element('[data-role="incorrect"]');
  const pendingCount = element('[data-role="pending"]');
  const finalTime = element('[data-role="final-time"]');
  const mistakesSection = element('.results-mistakes');
  const mistakesList = element('.mistake-list');
  const finishButton = element<HTMLButtonElement>('[data-action="finish"]');
  const reviewButton = element<HTMLButtonElement>('[data-action="review"]');
  const fullscreenButton = element<HTMLButtonElement>('[data-action="fullscreen"]');
  const startButton = element<HTMLButtonElement>('[data-action="start"]');
  const zoneSummary = element('.zone-summary');
  const zoneOptions = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="zone"]'));
  const countryPicker = element<HTMLSelectElement>('select[name="country"]');
  const cityPicker = element<HTMLSelectElement>('select[name="city"]');
  const modePicker = element<HTMLSelectElement>('select[name="mode"]');
  const confirmOption = element<HTMLInputElement>('input[name="confirm-answer"]');

  element('[data-role="map-count"]').textContent = countText(neighborhoods.length);

  let round: Round | null = null;
  let awaitingAnswer = false;
  let pendingAnswer: Neighborhood | undefined;
  let clockInterval: number | undefined;
  let feedbackTimeout: number | undefined;
  let resetViewTimeout: number | undefined;
  let selectedNeighborhoods = neighborhoods;

  const map = createNeighborhoodMap(element('.game-map'), cityData, selectAnswer);
  map.setSelectionEnabled(false);
  countryPicker.addEventListener('change', () => {
    const defaults = countryModeDefaults[countryPicker.value as CountryId];
    onCityChange(defaults[mode] ?? defaults.regiones, 'mode');
  });
  cityPicker.addEventListener('change', () => onCityChange(cityPicker.value, 'city'));
  modePicker.addEventListener('change', () => {
    const nextMode = modePicker.value as GameMode;
    const id = countryModeDefaults[country][nextMode];
    if (id) onCityChange(id, nextMode === 'regiones' ? 'mode' : 'city');
  });
  confirmOption.addEventListener('change', () => { options.confirmAnswers = confirmOption.checked; });

  function updateZoneSelection(): void {
    const checkedZones = new Set(zoneOptions.filter((option) => option.checked).map((option) => option.value));
    const chosenIds = new Set<string>();
    for (const zone of zones) {
      if (!checkedZones.has(zone.id)) continue;
      for (const id of zone.neighborhoodIds) chosenIds.add(id);
    }

    selectedNeighborhoods = neighborhoods.filter(({ id }) => chosenIds.has(id));
    const count = selectedNeighborhoods.length;
    startButton.disabled = count === 0;
    zoneSummary.textContent = count ? `${countText(count)} en la partida` :
      city.islandGroups ? 'Elige al menos una isla' : 'Elige al menos una zona';
    map.setNeighborhoods(chosenIds);
  }

  function setFullscreen(enabled: boolean): void {
    if (game.hasAttribute('data-fullscreen') === enabled) return;

    game.toggleAttribute('data-fullscreen', enabled);
    document.body.classList.toggle('game-fullscreen-open', enabled);
    const label = enabled ? 'Salir de pantalla completa' : 'Pantalla completa';
    fullscreenButton.setAttribute('aria-label', label);
    fullscreenButton.title = label;
    map.setFullscreen(enabled);
  }

  async function toggleFullscreen(): Promise<void> {
    if (game.hasAttribute('data-fullscreen')) {
      if (document.fullscreenElement === game) await document.exitFullscreen();
      else setFullscreen(false);
      return;
    }

    if (document.fullscreenEnabled && game.requestFullscreen) {
      try {
        await game.requestFullscreen();
        return;
      } catch {
        // Embedded browsers can reject native fullscreen and still use the viewport.
      }
    }
    setFullscreen(true);
  }

  fullscreenButton.addEventListener('click', () => void toggleFullscreen());
  function onFullscreenChange(): void {
    setFullscreen(document.fullscreenElement === game);
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !document.fullscreenElement) setFullscreen(false);
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('keydown', onKeyDown);

  function elapsedTime(activeRound: Round): number {
    return (activeRound.stoppedAt ?? performance.now()) - activeRound.startedAt;
  }

  function updateClock(): void {
    if (!round) return;
    const time = formatTime(elapsedTime(round));
    if (clock.textContent !== time) clock.textContent = time;
  }

  function stopClock(activeRound: Round): void {
    activeRound.stoppedAt ??= performance.now();
    window.clearInterval(clockInterval);
    updateClock();
  }

  function showMapFeedback(activeRound: Round, correctId?: string, incorrectId?: string): void {
    map.setHighlights({
      correctId,
      incorrectId,
      pendingId: pendingAnswer?.id,
      correctIds: activeRound.correctIds,
      revealedIds: new Set(activeRound.mistakes.map(({ expected }) => expected.id)),
    });
  }

  function setPendingAnswer(selected?: Neighborhood): void {
    pendingAnswer = selected;
    confirmation.hidden = selected === undefined;
    feedback.hidden = selected !== undefined;
    confirmationSelection.textContent = selected?.nombre ?? '';
  }

  function showQuestion(activeRound: Round): void {
    const next = activeRound.questions[activeRound.answers];
    progressText.textContent = `${activeRound.answers + 1} de ${activeRound.questions.length}`;
    question.textContent = next.nombre;
    question.toggleAttribute('data-long-name', next.nombre.length > 30);
    delete feedback.dataset.outcome;
    feedback.textContent = '';
    showMapFeedback(activeRound);
    awaitingAnswer = true;
    map.setSelectionEnabled(true);
  }

  function startRound(pool: Neighborhood[]): void {
    if (!pool.length || !roundView.hidden) return;
    round = {
      questions: shuffle(pool),
      answers: 0,
      correctIds: new Set(),
      mistakes: [],
      startedAt: performance.now(),
      stoppedAt: null,
    };

    game.dataset.screen = 'round';
    introView.hidden = true;
    resultsView.hidden = true;
    roundView.hidden = false;
    finishButton.disabled = false;
    roundProgress.max = round.questions.length;
    roundProgress.value = 0;
    map.resetView();
    showQuestion(round);
    updateClock();
    clockInterval = window.setInterval(updateClock, 200);
    question.focus();
  }

  function selectAnswer(id: string): void {
    const activeRound = round;
    const selected = neighborhoodsById.get(id);
    if (!activeRound || !awaitingAnswer || !selected) return;
    if (activeRound.correctIds.has(id) || activeRound.mistakes.some(({ expected }) => expected.id === id)) return;

    if (options.confirmAnswers) {
      if (pendingAnswer?.id === id) return;
      setPendingAnswer(selected);
      showMapFeedback(activeRound);
    } else {
      submitAnswer(activeRound, selected);
    }
  }

  function submitAnswer(activeRound: Round, selected: Neighborhood): void {
    setPendingAnswer();
    const expected = activeRound.questions[activeRound.answers];
    awaitingAnswer = false;
    activeRound.answers += 1;
    roundProgress.value = activeRound.answers;
    const isLastAnswer = activeRound.answers === activeRound.questions.length;
    if (isLastAnswer) {
      stopClock(activeRound);
      finishButton.disabled = true;
    }

    map.setSelectionEnabled(false);
    const correct = selected.id === expected.id;
    if (correct) activeRound.correctIds.add(expected.id);
    else activeRound.mistakes.push({ expected, selected });
    feedback.dataset.outcome = correct ? 'correct' : 'incorrect';
    feedback.textContent = correct
      ? 'Correcto'
      : `Has señalado ${selected.nombre}. ${feminine ? `La ${singular} correcta` : `El ${singular} correcto`} es ${expected.nombre}.`;
    showMapFeedback(activeRound, expected.id, correct ? undefined : selected.id);

    const feedbackDuration = correct ? 1050 : 2200;
    resetViewTimeout = window.setTimeout(() => map.resetView(true, isLastAnswer ? 1 : QUESTION_OVERVIEW_SCALE), feedbackDuration - 400);
    feedbackTimeout = window.setTimeout(() => {
      if (isLastAnswer) finishRound();
      else showQuestion(activeRound);
    }, feedbackDuration);
  }

  function finishRound(): void {
    if (!round || roundView.hidden) return;

    awaitingAnswer = false;
    setPendingAnswer();
    window.clearTimeout(feedbackTimeout);
    window.clearTimeout(resetViewTimeout);
    stopClock(round);
    map.setSelectionEnabled(false);
    showMapFeedback(round);

    correctCount.textContent = String(round.correctIds.size);
    incorrectCount.textContent = String(round.mistakes.length);
    pendingCount.textContent = String(round.questions.length - round.answers);
    finalTime.textContent = formatTime(elapsedTime(round));

    mistakesList.replaceChildren(...round.mistakes.map(({ expected, selected }) => {
      const entry = document.createElement('li');
      const expectedName = document.createElement('strong');
      const selectedName = document.createElement('span');
      expectedName.textContent = `Solicitado: ${expected.nombre}`;
      selectedName.textContent = `Elegido: ${selected.nombre}`;
      entry.append(expectedName, selectedName);
      return entry;
    }));
    mistakesSection.hidden = round.mistakes.length === 0;
    reviewButton.hidden = round.mistakes.length === 0;

    game.dataset.screen = 'results';
    roundView.hidden = true;
    resultsView.hidden = false;
    resultsHeading.focus();
  }

  startButton.addEventListener('click', () => startRound(selectedNeighborhoods));
  finishButton.addEventListener('click', finishRound);
  element('[data-action="confirm-answer"]').addEventListener('click', () => {
    if (round && awaitingAnswer && pendingAnswer) submitAnswer(round, pendingAnswer);
  });
  element('[data-action="cancel-answer"]').addEventListener('click', () => {
    if (!round || !pendingAnswer) return;
    setPendingAnswer();
    showMapFeedback(round);
    question.focus({ preventScroll: true });
  });
  element('[data-action="restart"]').addEventListener('click', () => startRound(selectedNeighborhoods));
  element('[data-action="settings"]').addEventListener('click', () => {
    round = null;
    game.dataset.screen = 'intro';
    resultsView.hidden = true;
    introView.hidden = false;
    map.setHighlights();
    map.resetView();
    element('.intro-view h2').focus();
  });
  reviewButton.addEventListener('click', () => {
    if (round) startRound(round.mistakes.map(({ expected }) => expected));
  });
  element('.zone-picker').addEventListener('change', updateZoneSelection);
  zoneSummary.textContent = `${countText(selectedNeighborhoods.length)} en la partida`;

  return () => {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    document.removeEventListener('keydown', onKeyDown);
    document.body.classList.remove('game-fullscreen-open');
    window.clearInterval(clockInterval);
    window.clearTimeout(feedbackTimeout);
    window.clearTimeout(resetViewTimeout);
    map.destroy();
  };
}
