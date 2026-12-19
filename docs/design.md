# Design direction

A concert seating chart with a ticket stub for the selected section. Left-align
the title and venue with the map edge. Centre the oval, leave room for the stage
and keep both dates in a single control. On mobile, follow the map with its stub.

    FluMap                 How it works    EN
    BTS in Kuala Lumpur          [Night 1 | Night 2]
    +--------------------------------+-------------+
    | [Map | List]       [Test type] | Find section|
    |         ( (  X  ) )            |  Section    |
    |                                |  - - - - -  |
    |        report legend           |  comparison |
    +--------------------------------+-------------+

Use #252043 (ink), #7043cb (iris), #ded3ff (lilac), #f4f3fb (mist),
#ff895b (selection) and white. Space Grotesk for numbers and titles,
DM Sans for controls and narrative. The stadium is the illustration.
A generic KPI grid would imply reliable totals and push the map below the fold.
Use the concert ticket shape to anchor the selected block instead. Always show
simulation status and keep counts readable without colour.
