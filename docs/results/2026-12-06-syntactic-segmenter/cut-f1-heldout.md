| Subset | texts | Model | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| all | 15000 | segmenter f1 | 85.5% | 89.9% | 84.9% | 71.2% | 89.6% |
| all | 15000 | tiny cutter it3 | 84.0% | 88.9% | 83.5% | 69.5% | 90.1% |
| all (not in the cutter's training rows) | 10258 | segmenter f1 | 88.6% | 90.6% | 87.9% | 75.2% | 91.4% |
| all (not in the cutter's training rows) | 10258 | tiny cutter it3 | 86.0% | 88.2% | 84.9% | 69.2% | 89.6% |
| real-segments | 5000 | segmenter f1 | 77.4% | 88.0% | 78.0% | 64.9% | 87.3% |
| real-segments | 5000 | tiny cutter it3 | 77.4% | 87.6% | 78.0% | 64.9% | 88.6% |
| real-segments (not in the cutter's training rows) | 998 | segmenter f1 | 75.8% | 87.5% | 77.4% | 64.7% | 88.6% |
| real-segments (not in the cutter's training rows) | 998 | tiny cutter it3 | 72.2% | 84.4% | 72.0% | 54.3% | 82.6% |
| real-segments-pieces | 5000 | segmenter f1 | 89.2% | 84.6% | 86.8% | 69.0% | 89.5% |
| real-segments-pieces | 5000 | tiny cutter it3 | 86.0% | 80.4% | 83.1% | 62.9% | 88.4% |
| real-segments-pieces (not in the cutter's training rows) | 4995 | segmenter f1 | 89.2% | 84.6% | 86.8% | 69.0% | 89.5% |
| real-segments-pieces (not in the cutter's training rows) | 4995 | tiny cutter it3 | 86.0% | 80.4% | 83.1% | 62.9% | 88.4% |
| real-segments-pieces, 1-20 words | 4903 | segmenter f1 | 89.9% | 85.6% | 87.9% | 70.5% | 89.7% |
| real-segments-pieces, 1-20 words | 4903 | tiny cutter it3 | 86.9% | 81.5% | 84.4% | 64.7% | 88.8% |
| real-segments-pieces, 1-20 words (not in the cutter's training rows) | 4898 | segmenter f1 | 89.9% | 85.6% | 87.9% | 70.5% | 89.7% |
| real-segments-pieces, 1-20 words (not in the cutter's training rows) | 4898 | tiny cutter it3 | 86.9% | 81.5% | 84.4% | 64.7% | 88.8% |
| real-segments-pieces, 21+ words | 97 | segmenter f1 | 54.6% | 71.0% | 54.0% | 45.9% | 84.8% |
| real-segments-pieces, 21+ words | 97 | tiny cutter it3 | 43.3% | 64.3% | 45.5% | 32.9% | 75.7% |
| real-segments-pieces, 21+ words (not in the cutter's training rows) | 97 | segmenter f1 | 54.6% | 71.0% | 54.0% | 45.9% | 84.8% |
| real-segments-pieces, 21+ words (not in the cutter's training rows) | 97 | tiny cutter it3 | 43.3% | 64.3% | 45.5% | 32.9% | 75.7% |
| real-segments, 1-20 words | 3787 | segmenter f1 | 89.1% | 92.5% | 89.1% | 79.1% | 92.2% |
| real-segments, 1-20 words | 3787 | tiny cutter it3 | 89.0% | 92.0% | 89.1% | 79.0% | 93.3% |
| real-segments, 1-20 words (not in the cutter's training rows) | 739 | segmenter f1 | 88.2% | 91.2% | 87.5% | 76.3% | 92.2% |
| real-segments, 1-20 words (not in the cutter's training rows) | 739 | tiny cutter it3 | 85.5% | 88.6% | 85.1% | 69.7% | 87.8% |
| real-segments, 21+ words | 1213 | segmenter f1 | 40.9% | 84.8% | 63.9% | 54.6% | 82.6% |
| real-segments, 21+ words | 1213 | tiny cutter it3 | 41.1% | 84.6% | 63.9% | 54.7% | 84.0% |
| real-segments, 21+ words (not in the cutter's training rows) | 259 | segmenter f1 | 40.2% | 85.0% | 65.1% | 56.6% | 85.5% |
| real-segments, 21+ words (not in the cutter's training rows) | 259 | tiny cutter it3 | 34.4% | 81.7% | 56.2% | 43.8% | 77.5% |
| syntactic pool | 5000 | segmenter f1 | 89.8% | 95.2% | 91.4% | 83.2% | 93.0% |
| syntactic pool | 5000 | tiny cutter it3 | 88.7% | 94.5% | 90.2% | 80.8% | 93.0% |
| syntactic pool (not in the cutter's training rows) | 4265 | segmenter f1 | 90.8% | 95.2% | 92.0% | 84.2% | 93.5% |
| syntactic pool (not in the cutter's training rows) | 4265 | tiny cutter it3 | 89.1% | 94.1% | 90.2% | 80.4% | 92.9% |
| syntactic pool, 1-20 words | 4720 | segmenter f1 | 91.2% | 95.1% | 92.1% | 84.5% | 94.1% |
| syntactic pool, 1-20 words | 4720 | tiny cutter it3 | 90.1% | 94.3% | 90.9% | 81.7% | 93.7% |
| syntactic pool, 1-20 words (not in the cutter's training rows) | 4074 | segmenter f1 | 91.9% | 95.1% | 92.5% | 85.6% | 94.8% |
| syntactic pool, 1-20 words (not in the cutter's training rows) | 4074 | tiny cutter it3 | 90.3% | 94.0% | 90.8% | 81.5% | 93.8% |
| syntactic pool, 21+ words | 280 | segmenter f1 | 66.4% | 95.5% | 86.6% | 78.6% | 89.3% |
| syntactic pool, 21+ words | 280 | tiny cutter it3 | 65.0% | 95.2% | 85.4% | 77.3% | 90.2% |
| syntactic pool, 21+ words (not in the cutter's training rows) | 191 | segmenter f1 | 67.0% | 95.7% | 87.2% | 78.4% | 88.2% |
| syntactic pool, 21+ words (not in the cutter's training rows) | 191 | tiny cutter it3 | 63.9% | 94.8% | 84.8% | 75.8% | 88.7% |
