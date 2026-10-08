"""Exécution des simulations en file de tâches.

Deux pièces, dans le même processus :

  1. **La file** (`queue.py`) — un pool de threads et un registre d'états gardé
     par un verrou. Elle admet un calcul, le lance, et sait dire où il en est.
  2. **L'API** — qui n'attend pas le résultat. Elle dépose une tâche, rend
     immédiatement un identifiant, et répond ensuite aux questions « où en
     est-elle ? ».

Une tâche reçoit **un dictionnaire et un identifiant de compte**, jamais un
objet vivant : elle ouvre sa propre session de base de données et la referme.
Cette discipline vient de l'époque où le calcul tournait dans un autre
processus ; elle est gardée parce qu'elle garantit qu'aucune tâche ne s'appuie
sur l'état de la requête qui l'a déposée.

Ce que ce choix coûte, et les contraintes de déploiement qui en découlent, sont
documentés en tête de `queue.py` — à lire avant de mettre l'API derrière
plusieurs processus.
"""
