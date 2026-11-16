## Backend
- [ ] Should use a local database (like MySQL) to store the results of uploaded receipt
- [x] Probably Django as fwk
- [ ] Db:
  - [ ] Users should be assigned to groups (for now just 1)


### Models

- [ ] Group
  - Each user should be assigned to a group (since this is a shared receipt app)
  - should contain a list of users and a name
- [ ] User
  - modified base django model, each user should login through email and password
  - should contain name, email, password, group (may be none at account creation) and id
- [ ] Receipt
  - Should contain a list of items (json), total price, date, and the user who uploaded it, and a file path to the original receipt (images will be stored in the server)
  - [ ] Receipttem
    - (intermediate model) should contain the name, total price, and quantity of the item
- [ ] ReceiptPayments
  - 1 to 1 relationship with receipt
  - should contain a list of users and the amount they are in debt for that receipt (ReceiptPaymentUser)
  - also should contain the a list of items (json) 
  - [ ] ReceiptPaymentUser
    - (intermediate model) should contain the user and the amount they paid for that receipt
    - also should contain all items that the user is in debt for (through ReceiptPaymentItem)
      - [ ] ReceiptPaymentItem
        - (intermediate model) should contain the item (ReceiptItem) and the user who is in debt for it
- [ ] Balance
  - 1 to 1 relationship with user, should contain the total balance of the user, so that it can be deduced from all receipts and payments the amount he is in debt for or how much he is owed from each user in the group (this maybe a cache model - updated every time a receipt is uploaded or a payment is made)
  

## Frontend
- [x] Simple (probably static Node.js) React server
- [ ] User should be able to correct all info in the parsed receipt
  - Manually add an item / delete one (with history)
  - Correct the price / name
- [ ] Allow user to see everyone's debt
- [ ] Home page
  - Probably a dashboad with all members as blocks; their balance,upload receipt,add manually a correction
