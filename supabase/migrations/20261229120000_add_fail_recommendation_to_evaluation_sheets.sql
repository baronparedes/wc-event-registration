begin;

-- Allow 'fail' (FAIL (F)) recommendation alongside Prayer Coach's 'trial_assignment' (TA)
alter table public.recruitment_evaluation_sheets
drop constraint if exists recruitment_evaluation_sheets_computed_recommendation_check;

alter table public.recruitment_evaluation_sheets
add constraint recruitment_evaluation_sheets_computed_recommendation_check check (
  computed_recommendation is null
  or computed_recommendation in (
    'passed',
    're_evaluate',
    're_train',
    'trial_assignment',
    'fail'
  )
);

alter table public.recruitment_evaluation_sheets
drop constraint if exists recruitment_evaluation_sheets_recommendation_check;

alter table public.recruitment_evaluation_sheets
add constraint recruitment_evaluation_sheets_recommendation_check check (
  recommendation is null
  or recommendation in (
    'passed',
    're_evaluate',
    're_train',
    'trial_assignment',
    'fail'
  )
);

commit;
