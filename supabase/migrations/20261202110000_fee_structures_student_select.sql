-- Students may read the fee structures their own (non-draft) invoices were billed from,
-- so their statement can show fee type and period. Nothing else is exposed.

drop policy if exists fee_structures_student_select on public.fee_structures;

create policy fee_structures_student_select
  on public.fee_structures
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.invoices i
      where i.fee_structure_id = fee_structures.id
        and i.student_id = auth.uid()
        and i.status <> 'draft'
    )
  );
