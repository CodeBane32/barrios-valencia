import { cities, cityTitle, loadCity } from './cities';
import { mountGame, type MapPicker } from './game';
import type { CityDefinition } from './types';
import './startup.css';

function start(root: HTMLElement): void {
  const options = { confirmAnswers: false };
  let activeRequest: AbortController | undefined;
  let disposeGame: (() => void) | undefined;

  function selectCity(id: string, focusPicker?: MapPicker): void {
    const city = cities.find((item) => item.id === id);
    if (!city) return;

    const url = new URL(window.location.href);
    url.searchParams.set('ciudad', city.id);
    window.history.replaceState(null, '', url);
    void showCity(city, focusPicker);
  }

  async function showCity(city: CityDefinition, focusPicker?: MapPicker): Promise<void> {
    activeRequest?.abort();
    disposeGame?.();
    disposeGame = undefined;

    const request = new AbortController();
    activeRequest = request;
    const state = document.createElement('div');
    state.className = 'load-status';
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.textContent = `Cargando el mapa de ${city.name}…`;
    state.append(message);
    root.replaceChildren(state);

    try {
      const data = await loadCity(city, request.signal);
      if (request.signal.aborted) return;

      document.title = cityTitle(city);
      disposeGame = mountGame(root, data, options, selectCity);
      if (focusPicker) root.querySelector<HTMLSelectElement>(`select[name="${focusPicker}"]`)?.focus({ preventScroll: true });
    } catch (error) {
      if (request.signal.aborted) return;
      console.error(error);
      message.textContent = `No se ha podido cargar el mapa de ${city.name}.`;
      message.setAttribute('role', 'alert');
      for (const option of cities) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = option.id === city.id ? 'Reintentar' : `Abrir ${option.name}`;
        button.addEventListener('click', () => selectCity(option.id));
        state.append(button);
      }
      root.replaceChildren(state);
    }
  }

  const requested = new URLSearchParams(location.search).get('ciudad');
  void showCity(cities.find((city) => city.id === requested) ?? cities[0]);
}

const root = document.querySelector<HTMLElement>('#app');
if (root) start(root);
