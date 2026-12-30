#pragma once
namespace stats {
struct Sample {
    double first;
    double second;
    double average() const;
};
}
