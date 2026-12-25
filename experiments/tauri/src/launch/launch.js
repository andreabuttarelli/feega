const desk = window.feegaDesktop.desk;
const why = document.querySelector('#why');
const again = document.querySelector('#again');
let failed = null;
const said = (state) => {
  why.textContent = state?.why ?? '';
  failed = state?.retry ?? null;
  again.hidden = !failed;
};

desk.onState(said);
desk.state().then(said);
again.addEventListener('click', () => desk.act('switch', failed));
document.querySelector('#pick').addEventListener('click', () => desk.act('pick-folder'));
