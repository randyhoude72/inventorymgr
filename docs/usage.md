# Inventory Application - How To Use

## Logging In

Go to the URL: https://<hosted location>/login

![Login Page](images/loginpage.png)

Then select the _Login with Google_ button. This will launch a Google Authentication popup window.

![Google Authentication](images/googlelogin.png)

You will need to trust the provider of the application. It will on initial login ask
that you trust it to edit some spread sheets. Those sheets should be owned by the
organization's google account and shared to user with editor privs so its OK that
this appliation is editing those documents.

Now that you are logged in, you will see the landing page. This will display any
inforamtional links you wanted for your organization.

![Landing Page](images/landingpage.png)

From the landing page you can select and inventory from the top. For this example I
will select Tents, because that is one of the object types I have for my example.

## Checking Out An Item

If you select one of the rows that is Available, the user will see the Checkout button
becomes enabled. You can then choose a user that will be borrowing this item and
press the checkout button. That will change the row to In Use by that person you
loaned the item out to.

![Checking Out An Item](images/checkout.png)

## Checking In An Item

If you select one of the rows that is In Use, the Checkin button becomes enabled.
Select Good Condition and click Checkin to return the item to Available. If you
select Broken, enter the required damage description in the inline form before
clicking Checkin. The item will be marked Broken, and the description will appear in
its notes and history. The item must be repaired before it can be used again.

![Checking In An Item](images/checkin.png)

## Repairing a Broken Item

If you select one of the rows that is Broken, the Repair button becomes enabled.
Enter a short description of the repair in the inline form. The resolution will also
be recorded in the item's history.

![Repairing In An Item](images/repair.png)

## Viewing the History of an Item

Lastly on any selected row, you can view the history for an item. This will be
displayed with most recent events at the top, allowing for quickly telling the basic
history of an item. This is useful for telling if someone returned a damaged object
without reporting that it needed repair or returning the item as dirty, etc...

![Viewing The History Of An Item](images/history.png)
