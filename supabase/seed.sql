insert into public.apps(slug,name,summary,description,category,status,published,registration_enabled)
values
 ('bhfind','BHFind','Find a place that feels like home.','Browse boarding houses, compare convenient locations, and keep your favorite places together. BHFind makes the search for your next home a little easier.','Lifestyle','Closed Testing',true,true),
 ('foodfind','FoodFIND','Discover your next favorite meal.','Explore local flavors, save dishes you want to try, and find something delicious around the corner. FoodFIND brings a little inspiration to every mealtime.','Food & Drink','Closed Testing',true,true),
 ('mortal-blade','Mortal Blade','Master your blade. Face the unknown.','Step into a shattered kingdom where every encounter tests your timing. Explore forgotten ruins, unlock powerful skills, and shape your own path through a fast-paced action adventure.','Action','Closed Testing',true,true)
on conflict(slug) do nothing;
