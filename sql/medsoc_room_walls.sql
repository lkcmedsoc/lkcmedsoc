-- MedSoc Room wall heights (% of a 2.7 m wall), from the room photos. Already applied; safe to re-run.
-- North = window wall (low cabinets), East = glass whiteboard, West = door, tall cupboards, low cabinets.
update app.things set elev_b=0,  elev_h=28 where kind='place' and room='MedSoc Room' and name in ('MR-MC-01','MR-MC-02','MR-MC-03','MR-MC-04','MR-MC-05','MR-SC-01');
update app.things set elev_b=0,  elev_h=37 where kind='place' and room='MedSoc Room' and name like 'MR-LC-0%' and stack_order=2;
update app.things set elev_b=37, elev_h=37 where kind='place' and room='MedSoc Room' and name like 'MR-LC-0%' and stack_order=1;
update app.things set elev_b=33, elev_h=44 where kind='place' and room='MedSoc Room' and name='MedSoc Room Whiteboard';
update app.things set elev_b=28, elev_h=40 where kind='place' and room='MedSoc Room' and name='-';
update app.things set elev_b=28, elev_h=30 where kind='place' and room='MedSoc Room' and name='El Print Boxes';

-- Student Lounge: low things are not full-height. Applied 2026-12-02.
update app.things set elev_b=0, elev_h=28 where kind='place' and room='Student Lounge' and name in ('SL-MC-07','SL-MC-08','SL-MC-09','SL-MC-10','SL-SC-07');
update app.things set elev_b=0, elev_h=33 where kind='place' and room='Student Lounge' and name in ('Sink cabinet','Sink cabinet 2','SL Sofa');
update app.things set elev_b=0, elev_h=55 where kind='place' and room='Student Lounge' and name='Student Lounge Brown Open Shelf';
update app.things set elev_b=0, elev_h=66 where kind='place' and room='Student Lounge' and name in ('Student Lounge White Open Shelf','Fridge');
