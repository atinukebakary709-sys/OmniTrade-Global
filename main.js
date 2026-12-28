// Réglages du site : ajouter le numéro WhatsApp sans +/espaces ou l’URL Formspree.
const WHATSAPP_NUMBER = "2290154408539";
const FORMSPREE_ENDPOINT = "";
const WHATSAPP_MESSAGE = "Bonjour OmniTrade Global, je souhaite parler d’une expédition.";

const whatsappHref = (message) => {
  const destination = `https://wa.me/${WHATSAPP_NUMBER}`;
  return `${destination}?text=${encodeURIComponent(message || WHATSAPP_MESSAGE)}`;
};

document.querySelectorAll("[data-whatsapp]").forEach((link) => {
  link.href = `https://wa.me/${WHATSAPP_NUMBER}`;
});

// Le header reste transparent en haut de page et devient contrasté au défilement.
const header = document.querySelector(".site-header");
const updateHeader = () => {
  if (header) header.classList.toggle("is-scrolled", window.scrollY > 24);
};
window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();

// Menu mobile avec fermeture au clic, à Échap et au retour au format desktop.
const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
const closeMenu = () => {
  if (!menuButton || !mainNav) return;
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Ouvrir le menu");
  mainNav.classList.remove("is-open");
};

if (menuButton && mainNav) {
  menuButton.addEventListener("click", () => {
    const open = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!open));
    menuButton.setAttribute("aria-label", open ? "Ouvrir le menu" : "Fermer le menu");
    mainNav.classList.toggle("is-open", !open);
  });
  mainNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth >= 900) closeMenu();
  });
}

// Accordéons FAQ : une seule réponse ouverte à la fois sur la page Processus.
document.querySelectorAll(".faq-item").forEach((item) => {
  item.addEventListener("toggle", () => {
    if (!item.open) return;
    document.querySelectorAll(".faq-item").forEach((other) => {
      if (other !== item) other.open = false;
    });
  });
});

// Convertisseur indicatif pour comparer volume et poids volumétrique.
const calculator = document.querySelector("#volume-calculator");
if (calculator) {
  const resultCbm = calculator.querySelector("#result-cbm");
  const resultVolumetric = calculator.querySelector("#result-volumetric");
  const resultChargeable = calculator.querySelector("#result-chargeable");
  const status = calculator.querySelector("#calculator-status");
  const format = (number, digits = 2) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(number);

  calculator.addEventListener("submit", (event) => {
    event.preventDefault();
    status.textContent = "";
    status.classList.remove("is-error");

    const length = Number(calculator.elements.namedItem("length").value);
    const width = Number(calculator.elements.namedItem("width").value);
    const height = Number(calculator.elements.namedItem("height").value);
    const actualWeight = Number(calculator.elements.namedItem("weight").value);
    const factor = Number(calculator.elements.namedItem("factor").value);

    if ([length, width, height, actualWeight, factor].some((value) => !Number.isFinite(value) || value <= 0)) {
      status.textContent = "Saisissez des dimensions, un poids et un coefficient supérieurs à zéro.";
      status.classList.add("is-error");
      return;
    }

    const cbm = (length * width * height) / 1_000_000;
    const volumetricWeight = cbm * factor;
    resultCbm.textContent = `${format(cbm, 3)} m³`;
    resultVolumetric.textContent = `${format(volumetricWeight)} kg`;
    resultChargeable.textContent = `${format(Math.max(actualWeight, volumetricWeight))} kg`;
  });
}

// Devis : Formspree si configuré, sinon ouverture d’un message WhatsApp prérempli.
const quoteForm = document.querySelector("#quote-form");
const formStatus = document.querySelector("#form-status");
if (quoteForm && formStatus) {
  const requiredFields = [...quoteForm.querySelectorAll("[required]")];
  const validationFields = [...new Set([...requiredFields, ...quoteForm.querySelectorAll('input[type="email"]')])];
  const originSelect = quoteForm.elements.namedItem("origin");
  const requestedOrigin = new URLSearchParams(window.location.search).get("origine");
  if (originSelect && requestedOrigin) {
    const option = [...originSelect.options].find((item) => item.value.startsWith(requestedOrigin));
    if (option) originSelect.value = option.value;
  }
  validationFields.forEach((field) => {
    field.addEventListener("input", () => {
      field.removeAttribute("aria-invalid");
      if (!field.validity.valid) field.setAttribute("aria-invalid", "true");
    });
    field.addEventListener("change", () => {
      if (field.validity.valid) field.removeAttribute("aria-invalid");
    });
  });

  quoteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    formStatus.textContent = "";
    formStatus.classList.remove("is-error");
    const invalid = validationFields.find((field) => !field.validity.valid);
    if (invalid) {
      invalid.setAttribute("aria-invalid", "true");
      invalid.focus();
      formStatus.textContent = "Vérifiez les champs obligatoires, l’email et le format du téléphone.";
      formStatus.classList.add("is-error");
      return;
    }

    const data = new FormData(quoteForm);
    const message = [
      "Demande de devis — OmniTrade Global",
      `Nom : ${data.get("name")}`,
      `Téléphone : ${data.get("phone")}`,
      `Email : ${data.get("email") || "Non précisé"}`,
      `Corridor / origine : ${data.get("origin")}`,
      `Ville / pays de destination : ${data.get("destination")}`,
      `Fret : ${data.get("freight")}`,
      `Marchandise : ${data.get("goods")}`,
      `Poids / volume estimé : ${data.get("estimate") || "Non précisé"}`,
      `Sourcing / assistance achat : ${data.get("support") || "Non précisé"}`,
      `Dimensions / détails : ${data.get("dimensions") || "Non précisé"}`,
      `Message : ${data.get("message") || "Non précisé"}`
    ].join("\n");
    const submitButton = quoteForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    if (FORMSPREE_ENDPOINT) {
      formStatus.textContent = "Envoi de votre demande…";
      try {
        const response = await fetch(FORMSPREE_ENDPOINT, {
          method: "POST",
          body: new FormData(quoteForm),
          headers: { Accept: "application/json" }
        });
        if (!response.ok) {
          formStatus.textContent = "L’envoi n’a pas abouti. Réessayez ou contactez-nous directement.";
          formStatus.classList.add("is-error");
          return;
        }
        formStatus.textContent = "Merci, votre demande a bien été transmise.";
        quoteForm.reset();
        requiredFields.forEach((field) => field.removeAttribute("aria-invalid"));
      } catch (error) {
        formStatus.textContent = "Le service d’envoi est momentanément inaccessible. Réessayez ou contactez-nous directement.";
        formStatus.classList.add("is-error");
      } finally {
        submitButton.disabled = false;
      }
      return;
    }

    const opened = window.open(whatsappHref(message), "_blank", "noopener,noreferrer");
    formStatus.textContent = opened
      ? "WhatsApp s’est ouvert avec votre demande préremplie. Vérifiez le message puis envoyez-le."
      : "Le navigateur a bloqué la fenêtre WhatsApp. Utilisez le lien WhatsApp du site pour envoyer votre demande.";
    submitButton.disabled = false;
  });
}

// Icônes Lucide : la page conserve son contenu si le CDN est temporairement indisponible.
if (window.lucide) window.lucide.createIcons();
