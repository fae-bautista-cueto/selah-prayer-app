DROP POLICY IF EXISTS "Users create circles" ON public.circles;
DROP POLICY IF EXISTS "Owner updates circle" ON public.circles;
DROP POLICY IF EXISTS "Owner deletes circle" ON public.circles;

CREATE POLICY "Users create circles"
  ON public.circles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owner updates circle"
  ON public.circles FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id);

CREATE POLICY "Owner deletes circle"
  ON public.circles FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);