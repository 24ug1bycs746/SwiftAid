#include <bits/stdc++.h>
using namespace std;

class BankAccount {
protected:
    int accountNumber;
    double balance;

public:
    BankAccount(int accNo, double initialBalance)
        : accountNumber(accNo), balance(initialBalance) {}

    virtual ~BankAccount() {}

    void deposit(double amount) {
        if (amount > 0)
            balance += amount;
        cout << "Balance: $" << balance << "\n";
    }

    void withdraw(double amount) {
        if (amount <= balance && amount > 0)
            balance -= amount;
        else
            cout << "Invalid or insufficient funds.\n";

        cout << "Balance: $" << balance << "\n";
    }

    virtual void calculateInterest() = 0;
};

class SavingsAccount : public BankAccount {
public:
    SavingsAccount(int accNo, double initialBalance)
        : BankAccount(accNo, initialBalance) {}

    void calculateInterest() override {
        balance += balance * 0.04;
        cout << "Interest applied. Balance: $" << balance << "\n";
    }
};

class CurrentAccount : public BankAccount {
public:
    CurrentAccount(int accNo, double initialBalance)
        : BankAccount(accNo, initialBalance) {}

    void calculateInterest() override {
        cout << "No interest for Current Account. Balance: $" << balance << "\n";
    }
};

int main() {
    BankAccount* ptr = nullptr;
    int ch, sub, acc;
    double amt;

    while (true) {
        cout << "\n1. Savings Account\n2. Current Account\n3. Exit\nChoice: ";
        cin >> ch;

        if (ch == 3) break;

        cout << "Acc No: ";
        cin >> acc;

        cout << "Initial: $";
        cin >> amt;

        if (ch == 1)
            ptr = new SavingsAccount(acc, amt);
        else if (ch == 2)
            ptr = new CurrentAccount(acc, amt);

        while (ptr) {
            cout << "1.Deposit 2.Withdraw 3.Interest 4.Close\nChoice: ";
            cin >> sub;

            if (sub == 4) {
                delete ptr;
                ptr = nullptr;
                break;
            }

            if (sub == 1) {
                cout << "Amount: ";
                cin >> amt;
                ptr->deposit(amt);
            }

            if (sub == 2) {
                cout << "Amount: ";
                cin >> amt;
                ptr->withdraw(amt);
            }

            if (sub == 3)
                ptr->calculateInterest();
        }
    }
    return 0;
}