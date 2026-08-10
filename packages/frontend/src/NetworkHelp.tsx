export function NetworkHelp(): React.JSX.Element {
  return (
    <main className="network-help">
      <a href="/table">← Retour à la table de marque</a>
      <p className="eyebrow">Aide réseau</p>
      <h1>Les tablettes ne rejoignent pas le poste</h1>
      <p>
        L’application fonctionne sans internet, mais le PC et les tablettes
        doivent être connectés au même réseau Wi-Fi local.
      </p>
      <ol>
        <li>
          <strong>Vérifiez le Wi-Fi.</strong> Sur le PC et chaque tablette,
          choisissez exactement le même nom de réseau.
        </li>
        <li>
          <strong>Déclarez le réseau « Privé » dans Windows.</strong> Ouvrez
          Paramètres → Réseau et Internet → Wi-Fi → Propriétés, puis choisissez
          « Réseau privé ».
        </li>
        <li>
          <strong>Autorisez le pare-feu.</strong> Si Windows affiche une
          demande, cochez « Réseaux privés » puis « Autoriser l’accès ».
          L’installateur ajoute normalement cette règle automatiquement.
        </li>
        <li>
          <strong>Désactivez l’isolation des appareils.</strong> Dans le
          routeur, l’option peut s’appeler « Isolation AP », « Client isolation
          » ou « Réseau invités ». Elle doit être désactivée.
        </li>
        <li>
          <strong>Réessayez avec l’adresse affichée.</strong> Saisissez l’URL en
          toutes lettres dans le navigateur de la tablette, sans moteur de
          recherche.
        </li>
      </ol>
      <p className="network-help-callout">
        Pour le jour J : réglez la veille des tablettes sur 15 à 30 minutes,
        laissez-les en charge et désactivez l’optimisation batterie du
        navigateur sur Android.
      </p>
    </main>
  );
}
