// The links remain in the header when scripting is unavailable.
const toggle = document.querySelector('button[aria-controls="navigation"]');
const navigation = document.getElementById('navigation');

function showMenu(open) {
	navigation.hidden = !open;
	toggle.setAttribute('aria-expanded', String(open));
	toggle.firstElementChild.className = open ? 'fas fa-times' : 'fas fa-bars';
}

showMenu(false);
toggle.hidden = false;

toggle.addEventListener('click', () => showMenu(navigation.hidden));
document.addEventListener('keydown', event => {
	if (event.key === 'Escape' && !navigation.hidden) {
		showMenu(false);
		toggle.focus();
	}
});

function closeOutside(event) {
	if (!navigation.hidden && !toggle.contains(event.target) && !navigation.contains(event.target)) {
		showMenu(false);
	}
}

document.addEventListener('click', closeOutside);
document.addEventListener('focusin', closeOutside);
navigation.addEventListener('click', event => {
	if (event.target.closest('a')) showMenu(false);
});
window.addEventListener('hashchange', () => showMenu(false));
