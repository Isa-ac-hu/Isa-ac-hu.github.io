import { element } from '../siteAssets.js';
import { project, world } from './atlasGeography.js';

function svg(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, value);
  return node;
}

export function createMap(map, countries, handlers) {
  const drawing = map.querySelector('svg');
  const grid = map.querySelector('.graticule');
  const land = map.querySelector('.land');
  const labels = map.querySelector('.map-labels');
  const markers = map.querySelector('.markers');
  const shapes = new Map();
  const buttons = new Map();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = matchMedia('(pointer: coarse)');
  let camera = world;
  let frame = 0;
  let places = [];
  let active;
  let scale = 1;
  let drag;
  let selectedShape;
  let hoverTimer;
  let touchGesture;
  let touchFrame = 0;

  for (let lon = -180; lon <= 180; lon += 30) {
    grid.append(svg('path', { d: `M${lon},-104V104` }));
  }
  for (let lat = -60; lat <= 90; lat += 30) {
    grid.append(svg('path', { d: `M-180,${project(0, lat)[1]}H180` }));
  }
  for (const country of countries) {
    const d = country.polygons
      .flatMap(({ rings }) =>
        rings.map(
          (ring) =>
            `M${ring
              .map(([lon, lat]) =>
                project(lon, lat)
                  .map((n) => n.toFixed(4))
                  .join(','),
              )
              .join('L')}Z`,
        ),
      )
      .join('');
    const shape = svg('path', { d, 'fill-rule': 'evenodd' });
    shapes.set(country.code, shape);
    land.append(shape);
  }
  for (const [name, lon, lat] of [
    ['North America', -110, 49],
    ['South America', -58, -25],
    ['Europe', 16, 53],
    ['Africa', 22, 5],
    ['Asia', 88, 49],
    ['Pacific Ocean', -138, -20],
    ['Atlantic Ocean', -40, 17],
    ['Indian Ocean', 77, -27],
  ]) {
    const [x, y] = project(lon, lat);
    const label = svg('text', { x, y });
    label.textContent = name;
    labels.append(label);
  }

  function render() {
    const { clientWidth: width, clientHeight: height } = map;
    if (!width || !height) return;
    scale = Math.min(width / camera.width, height / camera.height);
    const left = camera.x - width / scale / 2;
    const top = camera.y - height / scale / 2;
    drawing.setAttribute(
      'viewBox',
      `${left} ${top} ${width / scale} ${height / scale}`,
    );
    labels.style.display = camera.width < 200 ? 'none' : '';

    const groups = [];
    const separation = coarsePointer.matches ? 38 : 25;
    for (const place of places) {
      if (!place.point) continue;
      const [x, y] = [
        (place.point[0] - left) * scale,
        (place.point[1] - top) * scale,
      ];
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const neighbor = groups.find(
        (group) => Math.hypot(group.x - x, group.y - y) < separation,
      );
      if (neighbor) neighbor.members.push(place);
      else groups.push({ x, y, members: [place] });
    }
    const shown = new Set();
    for (const { x, y, members } of groups) {
      const key = members.map(({ id }) => id).join(',');
      shown.add(key);
      if (!buttons.has(key)) {
        const [first] = members;
        const single = members.length === 1;
        const button = element(
          'button',
          single ? 'marker' : 'marker cluster',
          single ? '' : members.length,
        );
        button.type = 'button';
        button.setAttribute(
          'aria-label',
          single ? first.name : `Show ${members.length} nearby locations`,
        );
        if (single) {
          button.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') {
              clearTimeout(hoverTimer);
              hoverTimer = setTimeout(() => {
                if (button.isConnected) handlers.preview(first);
              }, 130);
            }
          });
          button.addEventListener('pointerleave', () =>
            clearTimeout(hoverTimer),
          );
          button.addEventListener('focus', () => handlers.preview(first));
        }
        button.addEventListener('click', () =>
          single ? handlers.preview(first, true) : handlers.cluster(members),
        );
        markers.append(button);
        buttons.set(key, button);
      }
      const button = buttons.get(key);
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      button.classList.toggle(
        'current',
        members.some((place) => place === active),
      );
    }
    for (const [key, button] of buttons) {
      if (shown.has(key)) continue;
      if (document.activeElement === button) map.focus({ preventScroll: true });
      button.remove();
      buttons.delete(key);
    }
  }

  function move(target, duration = 520) {
    cancelAnimationFrame(frame);
    const start = camera;
    if (motion.matches) {
      camera = target;
      render();
      return;
    }
    const started = performance.now();
    const tick = (now) => {
      const t = 1 - (1 - Math.min(1, (now - started) / duration)) ** 3;
      camera = {
        x: start.x + (target.x - start.x) * t,
        y: start.y + (target.y - start.y) * t,
        width: start.width + (target.width - start.width) * t,
        height: start.height + (target.height - start.height) * t,
      };
      render();
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function zoomFactor(factor) {
    const adjusted = Math.max(
      0.12 / Math.max(camera.width, camera.height),
      Math.min(
        world.width / camera.width,
        world.height / camera.height,
        factor,
      ),
    );
    return adjusted;
  }

  function zoom(factor, duration) {
    const adjusted = zoomFactor(factor);
    move(
      {
        ...camera,
        width: camera.width * adjusted,
        height: camera.height * adjusted,
      },
      duration,
    );
  }

  function pan(dx, dy) {
    cancelAnimationFrame(frame);
    camera = {
      ...camera,
      x: Math.max(-180, Math.min(180, camera.x - dx / scale)),
      y: Math.max(-102, Math.min(102, camera.y - dy / scale)),
    };
    render();
  }

  map.addEventListener('pointerdown', (event) => {
    if (
      !event.isPrimary ||
      event.pointerType === 'touch' ||
      event.button !== 0 ||
      event.target.closest('button')
    )
      return;
    drag = event;
    map.setPointerCapture(event.pointerId);
  });
  map.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    pan(event.clientX - drag.clientX, event.clientY - drag.clientY);
    drag = event;
  });
  map.addEventListener('lostpointercapture', () => {
    drag = null;
  });

  function touchPoints(touches, bounds) {
    const first = touches[0];
    const second = touches[1] ?? first;
    return {
      x: (first.clientX + second.clientX) / 2 - bounds.left - bounds.width / 2,
      y: (first.clientY + second.clientY) / 2 - bounds.top - bounds.height / 2,
      distance: Math.max(
        1,
        Math.hypot(
          first.clientX - second.clientX,
          first.clientY - second.clientY,
        ),
      ),
    };
  }

  map.addEventListener(
    'touchstart',
    (event) => {
      const single =
        event.touches.length === 1 && map.closest('.atlas-fullscreen[open]');
      if (
        event.touches.length !== 2 &&
        (!single || event.target.closest('button'))
      )
        return;
      cancelAnimationFrame(frame);
      const bounds = map.getBoundingClientRect();
      touchGesture = {
        bounds,
        points: touchPoints(event.touches, bounds),
        count: event.touches.length,
      };
    },
    { passive: true },
  );
  map.addEventListener(
    'touchmove',
    (event) => {
      if (
        !touchGesture ||
        event.touches.length !== touchGesture.count ||
        !event.cancelable
      )
        return;
      event.preventDefault();
      const { bounds, points } = touchGesture;
      const next = touchPoints(event.touches, bounds);
      const factor = zoomFactor(points.distance / next.distance);
      const pixelsPerUnit = Math.min(
        bounds.width / camera.width,
        bounds.height / camera.height,
      );
      camera = {
        x: Math.max(
          -180,
          Math.min(
            180,
            camera.x + (points.x - next.x * factor) / pixelsPerUnit,
          ),
        ),
        y: Math.max(
          -102,
          Math.min(
            102,
            camera.y + (points.y - next.y * factor) / pixelsPerUnit,
          ),
        ),
        width: camera.width * factor,
        height: camera.height * factor,
      };
      touchGesture.points = next;
      if (!touchFrame)
        touchFrame = requestAnimationFrame(() => {
          touchFrame = 0;
          render();
        });
    },
    { passive: false },
  );
  for (const name of ['touchend', 'touchcancel']) {
    map.addEventListener(
      name,
      () => {
        touchGesture = null;
      },
      { passive: true },
    );
  }

  map.addEventListener(
    'wheel',
    (event) => {
      if (document.activeElement !== map || event.ctrlKey) return;
      event.preventDefault();
      if (event.deltaY < 0) zoom(0.78, 440);
      else zoom(1.25);
    },
    { passive: false },
  );
  map.addEventListener('keydown', (event) => {
    if (event.target !== map) return;
    const delta = {
      ArrowLeft: [45, 0],
      ArrowRight: [-45, 0],
      ArrowUp: [0, 45],
      ArrowDown: [0, -45],
    }[event.key];
    if (delta) pan(...delta);
    else if (event.key === '+' || event.key === '=') zoom(0.68);
    else if (event.key === '-') zoom(1.47);
    else return;
    event.preventDefault();
  });
  for (const control of map.querySelectorAll('[data-zoom]')) {
    control.addEventListener('click', () => {
      if (control.dataset.zoom === 'reset') handlers.reset();
      else
        zoom(
          control.dataset.zoom === 'in' ? 0.68 : 1.47,
          coarsePointer.matches ? 260 : undefined,
        );
    });
  }
  new ResizeObserver(render).observe(map);

  return {
    show(records, country, target) {
      places = records;
      selectedShape?.classList.remove('selected');
      selectedShape = shapes.get(country?.code);
      if (selectedShape) {
        selectedShape.classList.add('selected');
        land.append(selectedShape);
      }
      move(target);
      render();
    },
    highlight(place) {
      active = place;
      render();
    },
    locate(place) {
      if (place.point)
        move({ x: place.point[0], y: place.point[1], width: 1.4, height: 1.1 });
    },
  };
}
