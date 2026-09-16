"""Exécution des simulations en file de tâches.

Trois pièces, et il faut les trois :

  1. **Redis** — la file elle-même. Une simple liste, dans laquelle l'API pousse
     des tâches et dont le worker les retire.
  2. **Le worker** — un processus séparé, qui tourne en boucle : il prend une
     tâche, l'exécute, range le résultat, recommence.
  3. **L'API** — qui n'exécute plus rien. Elle dépose une tâche, rend
     immédiatement un identifiant, et répond ensuite aux questions « où en
     est-elle ? ».

Ce que RQ met réellement dans Redis, c'est **une référence de fonction et ses
arguments**, sérialisés. Le worker les relit, importe la fonction par son
chemin, et l'appelle. Deux conséquences qui expliquent presque tout le reste
de ce paquet :

  - le worker doit pouvoir importer cette fonction, donc tourner sur le même
    code que l'API — c'est pourquoi le docker-compose lui donne la même image,
    avec une commande différente ;
  - les arguments doivent être sérialisables, donc surtout pas un objet
    SQLAlchemy attaché à une session qui n'existe plus. On passe un identifiant
    de compte, et la tâche rouvre sa propre session.
"""
