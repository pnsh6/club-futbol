-- Nombres de la liga sin vincular quedan como 'automáticos' (pendientes), para que la próxima lectura los vuelva a intentar.
UPDATE league_names SET auto = 1 WHERE player_id IS NULL;
