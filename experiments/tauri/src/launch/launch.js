const desk = window.feegaDesktop.desk;
const why = document.querySelector('#why');
const again = document.querySelector('#again');
const back = document.querySelector('#back');
const pick = document.querySelector('#pick');
const empty = document.querySelector('#empty');
let failed = null;
let before = null;
const said = (state) => {
  why.textContent = state?.why ?? '';
  failed = state?.retry ?? null;
  again.hidden = !failed;
  before = state?.back ?? null;
  back.hidden = !before;
  pick.hidden = Boolean(state?.starting);
  empty.hidden = pick.hidden || failed !== null;
};

desk.onState(said);
desk.state().then(said);
again.addEventListener('click', () => desk.act('switch', failed));
back.addEventListener('click', () => desk.act('switch', before));
pick.addEventListener('click', () => desk.act('pick-folder'));
