// First-launch setup (FR-2) and car profile edit (FR-1). Routes: #/setup, #/car
import { S } from '../i18n/sk.js';
import { esc, parseNum, numToInput } from '../util.js';
import { getCar, saveCar } from '../services/data.js';
import { $, sheet, cancelBtn, saveBtn, toast, goBack, alertDialog } from '../ui.js';

export default async function setupView(root, params, route) {
  const isSetup = route === '/setup';
  const car = (await getCar()) || { fuelType: 'petrol' };

  const form = `
    ${isSetup ? `<div class="intro"><div class="intro-icon">🚗</div><h2>${esc(S.setupTitle)}</h2><p>${esc(S.setupIntro)}</p></div>` : ''}
    <form id="car-form" class="group" novalidate>
      <label class="row-field"><span>${esc(S.carName)}</span>
        <input name="name" value="${esc(car.name || '')}" placeholder="${esc(S.carNamePh)}" autocomplete="off"></label>
      <label class="row-field"><span>${esc(S.carMake)}</span>
        <input name="make" value="${esc(car.make || '')}" placeholder="${esc(S.optional)}" autocomplete="off"></label>
      <label class="row-field"><span>${esc(S.carModel)}</span>
        <input name="model" value="${esc(car.model || '')}" placeholder="${esc(S.optional)}" autocomplete="off"></label>
      <label class="row-field"><span>${esc(S.carPlate)}</span>
        <input name="plate" value="${esc(car.plate || '')}" placeholder="${esc(S.optional)}" autocomplete="off" autocapitalize="characters"></label>
      <div class="row-field"><span>${esc(S.fuelType)}</span>
        <div class="segmented small" id="fuel-type">
          <button type="button" data-v="petrol" class="${car.fuelType === 'petrol' ? 'on' : ''}">${esc(S.petrol)}</button>
          <button type="button" data-v="diesel" class="${car.fuelType === 'diesel' ? 'on' : ''}">${esc(S.diesel)}</button>
        </div></div>
      <label class="row-field"><span>${esc(S.tankCapacity)}</span>
        <input name="tank" inputmode="decimal" value="${numToInput(car.tankCapacityL)}" placeholder="${esc(S.optional)}"></label>
      <label class="row-field"><span>${esc(S.initialOdometer)}</span>
        <input name="odo" inputmode="numeric" value="${numToInput(car.initialOdometerKm)}" placeholder="0"></label>
    </form>
    ${isSetup ? `<button class="btn primary block" type="button" data-save>${esc(S.continue)}</button>` : ''}`;

  sheet(root, {
    title: isSetup ? S.appName : S.carTitle,
    left: isSetup ? '' : cancelBtn(),
    right: isSetup ? '' : saveBtn(),
    body: form,
  });

  let fuelType = car.fuelType || 'petrol';
  root.querySelectorAll('#fuel-type button').forEach(b => {
    b.onclick = () => {
      fuelType = b.dataset.v;
      root.querySelectorAll('#fuel-type button').forEach(x => x.classList.toggle('on', x === b));
    };
  });

  const cancel = root.querySelector('[data-cancel]');
  if (cancel) cancel.onclick = () => goBack('#/settings');

  root.querySelectorAll('[data-save]').forEach(btn => {
    btn.onclick = async () => {
      const f = $('#car-form', root).elements;
      const name = f.name.value.trim();
      const odo = parseNum(f.odo.value);
      if (!name) return alertDialog({ message: S.errCarName });
      if (odo === null || odo < 0) return alertDialog({ message: S.errInitialOdo });
      const tank = parseNum(f.tank.value);
      await saveCar({
        name,
        make: f.make.value.trim(),
        model: f.model.value.trim(),
        plate: f.plate.value.trim().toUpperCase(),
        fuelType,
        tankCapacityL: tank && tank > 0 ? tank : null,
        initialOdometerKm: Math.round(odo),
      });
      toast(S.saved);
      if (isSetup) location.replace('#/');
      else goBack('#/settings');
    };
  });
}
