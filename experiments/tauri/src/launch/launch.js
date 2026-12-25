const desk = window.feegaDesktop.desk;
const why = document.querySelector('#why');
const said = (state) => (why.textContent = state?.why ?? '');

desk.onState(said);
desk.state().then(said);
document.querySelector('button').addEventListener('click', () => desk.act('pick-folder'));
