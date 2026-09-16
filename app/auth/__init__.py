"""Account and session management for the EPIMAP-MA API.

Deliberately kept in one package, independent from the scientific engine: the
simulation code knows nothing about users, and this package knows nothing about
epidemiology. Dropping it only requires removing the router and the
``current_user`` dependency from the protected endpoints.
"""
