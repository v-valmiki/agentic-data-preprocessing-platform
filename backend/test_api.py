# backend/test_api.py

import requests
import json

BASE_URL = "http://localhost:8000"

def test_upload():
    """Test file upload"""
    with open('sample_data.csv', 'rb') as f:
        files = {'file': ('sample_data.csv', f, 'text/csv')}
        response = requests.post(f'{BASE_URL}/upload', files=files)
    
    print("Upload Response:", response.status_code)
    data = response.json()
    print(json.dumps(data, indent=2))
    return data['id']

def test_command(dataset_id):
    """Test command execution"""
    payload = {
        "dataset_id": dataset_id,
        "command": "Remove rows where age is null"
    }
    response = requests.post(f'{BASE_URL}/command', json=payload)
    
    print("\nCommand Response:", response.status_code)
    data = response.json()
    print(json.dumps(data, indent=2))
    return data.get('new_dataset_id')

def test_history(dataset_id):
    """Test history retrieval"""
    response = requests.get(f'{BASE_URL}/history/{dataset_id}')
    
    print("\nHistory Response:", response.status_code)
    data = response.json()
    print(f"Total operations: {data['total_operations']}")

if __name__ == "__main__":
    print("Testing Agentic Data Assistant API\n")
    print("="*50)
    
    # Create sample data
    import pandas as pd
    df = pd.DataFrame({
        'name': ['Alice', 'Bob', None, 'David'],
        'age': [25, 30, 35, None],
        'salary': [50000, 60000, 75000, 80000]
    })
    df.to_csv('sample_data.csv', index=False)
    
    # Run tests
    dataset_id = test_upload()
    new_dataset_id = test_command(dataset_id)
    if new_dataset_id:
        test_history(new_dataset_id)