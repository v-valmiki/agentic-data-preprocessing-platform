import requests
import json

# First, upload a test file to get a dataset_id
import pandas as pd
df = pd.DataFrame({
    'name': ['Alice', 'Bob', 'Charlie'],
    'age': [25, 30, 35],
    'salary': [50000, 60000, 75000]
})
df.to_csv('test_data.csv', index=False)

# Upload
with open('test_data.csv', 'rb') as f:
    files = {'file': ('test_data.csv', f, 'text/csv')}
    response = requests.post('http://localhost:8000/upload', files=files)
    print(f"Upload Status: {response.status_code}")
    
    if response.status_code == 200:
        dataset_id = response.json()['id']
        print(f"Dataset ID: {dataset_id}")
        
        # Now test command
        command_payload = {
            "dataset_id": dataset_id,
            "command": "Remove rows where age is null"
        }
        
        print("\nTesting command endpoint...")
        cmd_response = requests.post(
            'http://localhost:8000/command',
            json=command_payload,
            timeout=30
        )
        
        print(f"Command Status: {cmd_response.status_code}")
        print(f"Response: {json.dumps(cmd_response.json(), indent=2)}")
    else:
        print(f"Upload failed: {response.text}")