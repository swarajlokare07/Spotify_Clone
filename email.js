const modal = document.getElementById("authModal");
const signupBtn = document.querySelector(".signupbtn");
const loginBtn = document.querySelector(".loginbtn");
const closeBtn = document.querySelector(".closeAuth");
const formTitle = document.getElementById("formTitle");
const authForm = document.getElementById("authForm");
const authButtons = document.getElementById("authButtons");
const fullNameInput = document.getElementById("authFullName");
const emailInput = document.getElementById("authEmail");

let isSignup = true;

function updateForm() {
    const toggleSpan = document.getElementById("toggleAuth");
    if (isSignup) {
        formTitle.innerText = "Sign Up";
        fullNameInput.style.display = "block";
        fullNameInput.required = true;
        toggleSpan.parentElement.innerHTML =
            'Already have an account? <span id="toggleAuth">Log in</span>';
    } else {
        formTitle.innerText = "Log In";
        fullNameInput.style.display = "none";
        fullNameInput.required = false;
        toggleSpan.parentElement.innerHTML =
            'Don’t have an account? <span id="toggleAuth">Sign up</span>';
    }

    document.getElementById("toggleAuth").addEventListener("click", toggleMode);
}

function toggleMode() {
    isSignup = !isSignup;
    updateForm();
}

signupBtn.addEventListener("click", () => {
    isSignup = true;
    updateForm();
    modal.style.display = "flex";
});

loginBtn.addEventListener("click", () => {
    isSignup = false;
    updateForm();
    modal.style.display = "flex";
});

closeBtn.addEventListener("click", () => {
    modal.style.display = "none";
});

window.addEventListener("click", (e) => {
    if (e.target === modal) {
        modal.style.display = "none";
    }
});

authForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const displayUser = isSignup
        ? fullNameInput.value.trim() || "Listener"
        : emailInput.value.split("@")[0] || "Listener";

    modal.style.display = "none";
    authForm.reset();
    authButtons.innerHTML = `<span class="userChip">Hi, ${displayUser}</span>`;
});

document.getElementById("toggleAuth").addEventListener("click", toggleMode);
