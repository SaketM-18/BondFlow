from eth_account import Account
Account.enable_unaudited_hdwallet_features()
mnemonic = "test test test test test test test test test test test junk"

print("="*60)
for i in range(5):
    acct = Account.from_mnemonic(mnemonic, account_path=f"m/44'/60'/0'/0/{i}")
    print(f"Account {i}: {acct.address}")
    print(f"Private Key: {acct.key.hex()}")
    print("-" * 60)
